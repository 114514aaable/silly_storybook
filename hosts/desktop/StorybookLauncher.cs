using System;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Net;
using System.Net.Sockets;
using System.Threading;
using System.Windows.Forms;

/// <summary>
/// Storybook 桌面启动器（零依赖：用 Windows 自带的 .NET Framework 编译器构建）。
///
/// 它只做四件事：
///   1. 找到 node.exe，后台启动 hosts/web/server.mjs；
///   2. 等端口可用；
///   3. 用 Edge 的 --app 模式开一个无地址栏窗口，尺寸按 1440×900 画布算；
///   4. 窗口关掉后杀掉 node 进程。
///
/// 布局不受窗口大小影响，靠的是页面里的固定画布等比缩放（见 public/app.js 的 fitStage）。
/// </summary>
internal static class Program
{
    private const int DesignWidth = 1440;
    private const int DesignHeight = 900;

    private static bool _quiet;
    private static string _baseDir = AppDomain.CurrentDomain.BaseDirectory;

    [STAThread]
    private static int Main(string[] args)
    {
        _quiet = args.Length > 0 && string.Equals(args[0], "--check", StringComparison.OrdinalIgnoreCase);
        Trace("main args=" + string.Join(" ", args));
        try
        {
            return Run(args);
        }
        catch (Exception error)
        {
            Fail(error.Message);
            return 1;
        }
    }

    private static int Run(string[] args)
    {
        string baseDir = AppDomain.CurrentDomain.BaseDirectory;
        string repoRoot = Path.GetFullPath(Path.Combine(baseDir, "..", ".."));
        string serverPath = Path.Combine(repoRoot, "hosts", "web", "server.mjs");

        string node = FindNode();
        Trace("node=" + (node ?? "<null>"));
        if (node == null)
        {
            Fail("找不到 node.exe。请安装 Node.js 24+，或把 node 加进 PATH。");
            return 2;
        }

        if (!File.Exists(serverPath))
        {
            Fail("找不到服务入口：" + serverPath);
            return 2;
        }

        string edge = FindEdge();
        Trace("edge=" + (edge ?? "<null>") + " server=" + serverPath);
        if (edge == null)
        {
            Fail("找不到 Microsoft Edge。");
            return 3;
        }

        int devtoolsPort = ReadPortArg(args, "--devtools");
        int[] windowSize = ReadWindowSize();
        Trace("window=" + windowSize[0] + "x" + windowSize[1]);

        int port = FindFreePort();
        Trace("port=" + port);
        Process server = StartServer(node, serverPath, repoRoot, port);

        try
        {
            if (!WaitForServer(port, 15000))
            {
                Fail("本地服务启动超时（端口 " + port + "）。");
                return 4;
            }

            Trace("server up");

            if (_quiet)
            {
                string line = "ok port=" + port + " node=" + node;
                Console.WriteLine(line);
                File.WriteAllText(Path.Combine(_baseDir, "launcher-check.txt"), line);
                return 0;
            }

            string profile = Path.Combine(_baseDir, ".edge-profile");
            if (!StartBrowser(edge, BuildEdgeArgs(port, profile, windowSize[0], windowSize[1], devtoolsPort), profile))
            {
                Fail("Edge 启动失败（窗口没有出现）。");
                return 5;
            }

            WaitForBrowser(profile, server);
            return 0;
        }
        finally
        {
            try
            {
                if (server != null && !server.HasExited) server.Kill();
            }
            catch
            {
                // 退出时收不到子进程不算失败。
            }
        }
    }


    /// <summary>
    /// 用 cmd /c start 启动 Edge：start 会把浏览器从我们的句柄网络上摘出去。
    /// 直接 Process.Start 会让 Edge 继承启动器的 stdio（在某些宿主里 Edge 会因此以 21 退出）。
    /// </summary>
    private static bool StartBrowser(string edge, string args, string profile)
    {
        ProcessStartInfo start = new ProcessStartInfo();
        start.FileName = edge;
        start.Arguments = args;
        start.UseShellExecute = false;
        start.CreateNoWindow = true;
        start.RedirectStandardOutput = true;
        start.RedirectStandardError = true;

        Process browser = Process.Start(start);
        if (browser != null)
        {
            Drain(browser.StandardOutput);
            Drain(browser.StandardError);
        }

        int waited = 0;
        while (waited < 15000 && !BrowserAlive(profile))
        {
            Thread.Sleep(400);
            waited += 400;
        }

        return BrowserAlive(profile);
    }
    private static void WaitForBrowser(string profile, Process server)
    {
        while (BrowserAlive(profile))
        {
            if (server != null && server.HasExited)
            {
                Trace("server exited; closing browser");
                KillBrowser(profile);
                break;
            }

            Thread.Sleep(700);
        }
    }

    private static void KillBrowser(string profile)
    {
        try
        {
            using (ManagementObjectSearcher searcher = new ManagementObjectSearcher(
                "SELECT ProcessId, CommandLine FROM Win32_Process WHERE Name='msedge.exe'"))
            {
                foreach (ManagementObject item in searcher.Get())
                {
                    object commandLine = item["CommandLine"];
                    if (commandLine == null) continue;
                    if (commandLine.ToString().IndexOf(profile, StringComparison.OrdinalIgnoreCase) < 0) continue;
                    try
                    {
                        Process.GetProcessById(Convert.ToInt32(item["ProcessId"])).Kill();
                    }
                    catch
                    {
                        // 进程可能已经退出。
                    }
                }
            }
        }
        catch
        {
            // 收拾不了就算了。
        }
    }

    private static bool BrowserAlive(string profile)
    {
        try
        {
            using (ManagementObjectSearcher searcher = new ManagementObjectSearcher(
                "SELECT CommandLine FROM Win32_Process WHERE Name='msedge.exe'"))
            {
                foreach (ManagementObject item in searcher.Get())
                {
                    object commandLine = item["CommandLine"];
                    if (commandLine != null &&
                        commandLine.ToString().IndexOf(profile, StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        return true;
                    }
                }
            }
        }
        catch
        {
            return true;
        }

        return false;
    }
    private static int ReadPortArg(string[] args, string name)
    {
        for (int index = 0; index < args.Length - 1; index++)
        {
            if (string.Equals(args[index], name, StringComparison.OrdinalIgnoreCase))
            {
                int port;
                if (int.TryParse(args[index + 1], out port) && port > 0 && port < 65536) return port;
            }
        }
        return 0;
    }

    /// <summary>
    /// 读 hosts/desktop/window.json（由设置页写），失败就回落到 1440×900。
    /// 没有引入 JSON 库：只认 "width" / "height" 两个数字字段。
    /// </summary>
    private static int[] ReadWindowSize()
    {
        int[] fallback = new int[] { DesignWidth, DesignHeight };
        try
        {
            string file = Path.Combine(_baseDir, "window.json");
            if (!File.Exists(file)) return fallback;

            string json = File.ReadAllText(file);
            int width = ExtractNumber(json, "width");
            int height = ExtractNumber(json, "height");

            if (width < 1180 || height < 700 || width > 4000 || height > 3000) return fallback;
            return new int[] { width, height };
        }
        catch
        {
            return fallback;
        }
    }

    private static int ExtractNumber(string json, string key)
    {
        string pattern = "\"" + key + "\"";
        int index = json.IndexOf(pattern, StringComparison.OrdinalIgnoreCase);
        if (index < 0) return -1;

        int colon = json.IndexOf(':', index);
        if (colon < 0) return -1;

        int start = colon + 1;
        while (start < json.Length && char.IsWhiteSpace(json[start])) start++;

        int end = start;
        while (end < json.Length && char.IsDigit(json[end])) end++;
        if (end == start) return -1;

        int value;
        return int.TryParse(json.Substring(start, end - start), out value) ? value : -1;
    }

    private static string BuildEdgeArgs(int port, string profile, int width, int height, int devtoolsPort)
    {
        return "--app=http://127.0.0.1:" + port + "/"
            + " --window-size=" + (width + 24) + "," + (height + 56)
            + " --user-data-dir=\"" + profile + "\""
            + " --no-first-run --no-default-browser-check --disable-background-mode"
            + " --disable-sync"
            + " --disable-features=Translate,msEdgeSidebar,msImplicitSignin,EdgeSyncPromo"
            + (devtoolsPort > 0 ? " --remote-debugging-port=" + devtoolsPort : "");
    }

    private static Process StartServer(string node, string serverPath, string workDir, int port)
    {
        ProcessStartInfo start = new ProcessStartInfo();
        start.FileName = node;
        start.Arguments = "\"" + serverPath + "\" --port " + port;
        start.WorkingDirectory = workDir;
        start.UseShellExecute = false;
        start.CreateNoWindow = true;
        start.RedirectStandardOutput = true;
        start.RedirectStandardError = true;

        Process process = Process.Start(start);
        Drain(process.StandardOutput);
        Drain(process.StandardError);
        return process;
    }

    /// <summary>
    /// 把子进程输出抽干并丢弃：否则 node 会继承启动器的标准句柄，
    /// 宿主（或任何管道调用方）会一直等不到 EOF。
    /// </summary>
    private static void Drain(System.IO.StreamReader reader)
    {
        Thread thread = new Thread(delegate()
        {
            try
            {
                reader.ReadToEnd();
            }
            catch
            {
                // 进程结束时读失败是正常的。
            }
        });
        thread.IsBackground = true;
        thread.Start();
    }

    private static void Trace(string message)
    {
        try
        {
            string line = DateTime.Now.ToString("HH:mm:ss") + " " + message + Environment.NewLine;
            File.AppendAllText(Path.Combine(_baseDir, "launcher.log"), line);
        }
        catch
        {
            // 调试信息写不进去不影响启动。
        }
    }

    private static bool WaitForServer(int port, int timeoutMs)
    {
        int waited = 0;
        while (waited < timeoutMs)
        {
            try
            {
                using (TcpClient client = new TcpClient())
                {
                    IAsyncResult result = client.BeginConnect(IPAddress.Loopback, port, null, null);
                    if (result.AsyncWaitHandle.WaitOne(300))
                    {
                        client.EndConnect(result);
                        return true;
                    }
                }
            }
            catch
            {
                // 还没起来，继续等。
            }

            Thread.Sleep(150);
            waited += 150;
        }

        return false;
    }

    private static int FindFreePort()
    {
        TcpListener listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        int port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }

    private static string FindNode()
    {
        string[] candidates = new string[]
        {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "nodejs", "node.exe"),
        };

        foreach (string candidate in candidates)
        {
            if (File.Exists(candidate)) return candidate;
        }

        string path = Environment.GetEnvironmentVariable("PATH");
        if (path != null)
        {
            foreach (string dir in path.Split(';'))
            {
                if (dir.Trim().Length == 0) continue;
                try
                {
                    string full = Path.Combine(dir.Trim(), "node.exe");
                    if (File.Exists(full)) return full;
                }
                catch
                {
                    // 忽略非法 PATH 项。
                }
            }
        }

        return null;
    }

    private static string FindEdge()
    {
        string[] candidates = new string[]
        {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "Edge", "Application", "msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft", "Edge", "Application", "msedge.exe"),
        };

        foreach (string candidate in candidates)
        {
            if (File.Exists(candidate)) return candidate;
        }

        return null;
    }

    private static void Fail(string message)
    {
        Console.Error.WriteLine(message);
        try
        {
            File.WriteAllText(Path.Combine(_baseDir, "launcher-error.txt"), message);
            if (!_quiet)
            {
                MessageBox.Show(message, "Storybook 启动失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
        catch
        {
            // 连提示都失败就算了。
        }
    }
}
