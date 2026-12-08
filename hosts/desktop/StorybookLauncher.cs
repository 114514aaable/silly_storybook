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
            if (!StartBrowser(edge, BuildEdgeArgs(port, profile), profile))
            {
                Fail("Edge 启动失败（窗口没有出现）。");
                return 5;
            }

            WaitForBrowser(profile);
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
        string cmdPath = Path.Combine(Environment.SystemDirectory, "cmd.exe");
        ProcessStartInfo start = new ProcessStartInfo();
        start.FileName = cmdPath;
        start.Arguments = "/c start \"\" \"" + edge + "\" " + args;
        start.UseShellExecute = false;
        start.CreateNoWindow = true;
        start.RedirectStandardOutput = true;
        start.RedirectStandardError = true;

        Process cmd = Process.Start(start);
        if (cmd != null)
        {
            Drain(cmd.StandardOutput);
            Drain(cmd.StandardError);
            cmd.WaitForExit(10000);
        }

        int waited = 0;
        while (waited < 12000 && !BrowserAlive(profile))
        {
            Thread.Sleep(400);
            waited += 400;
        }

        if (BrowserAlive(profile)) return true;

        // 兜底：直接 ShellExecute（有的环境里 cmd/start 不转发参数）。
        ProcessStartInfo direct = new ProcessStartInfo();
        direct.FileName = edge;
        direct.Arguments = args;
        direct.UseShellExecute = true;
        Process.Start(direct);

        waited = 0;
        while (waited < 12000 && !BrowserAlive(profile))
        {
            Thread.Sleep(400);
            waited += 400;
        }

        return BrowserAlive(profile);
    }

    private static void WaitForBrowser(string profile)
    {
        while (BrowserAlive(profile))
        {
            Thread.Sleep(700);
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
    private static string BuildEdgeArgs(int port, string profile)
    {
        return "--app=http://127.0.0.1:" + port + "/"
            + " --window-size=" + (DesignWidth + 24) + "," + (DesignHeight + 56)
            + " --user-data-dir=\"" + profile + "\""
            + " --no-first-run --no-default-browser-check --disable-background-mode"
            + " --disable-features=Translate,msEdgeSidebar";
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
