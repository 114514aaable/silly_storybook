using System.Diagnostics;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Storybook.Desktop;

/// <summary>
/// Storybook 桌面壳（WebView2）。
///
/// 只做三件事：
///   1. 找 node.exe，后台启动 hosts/web/server.mjs（随机空闲端口）；
///   2. 等 /api/menu 返回 200；
///   3. 开一个 WinForms 窗口，把 WebView2 指到本地页面；关窗口杀 node。
///
/// 页面里的主菜单/游戏页/分辨率自适应都在 Web 侧，壳不掺和业务。
/// </summary>
internal static class Program
{
    private const int DefaultWidth = 1440;
    private const int DefaultHeight = 900;
    private const int MinWidth = 1180;
    private const int MinHeight = 700;

    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(2) };

    [STAThread]
    private static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();

        try
        {
            Run();
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "Storybook 启动失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private static void Run()
    {
        string repoRoot = FindRepoRoot(AppContext.BaseDirectory);
        string serverPath = Path.Combine(repoRoot, "hosts", "web", "server.mjs");
        string nodePath = FindNode();

        (int width, int height) = ReadWindowSize(Path.Combine(repoRoot, "hosts", "desktop"));
        int port = FindFreePort();

        Process server = StartServer(nodePath, serverPath, repoRoot, port);
        try
        {
            WaitForServer(port, TimeSpan.FromSeconds(25));
            Application.Run(CreateWindow(port, width, height, server));
        }
        finally
        {
            KillQuietly(server);
        }
    }

    // ------------------------------------------------------------ 窗口

    private static Form CreateWindow(int port, int width, int height, Process server)
    {
        Form form = new()
        {
            Text = "酒馆的一夜",
            StartPosition = FormStartPosition.CenterScreen,
            WindowState = FormWindowState.Maximized,
            BackColor = Color.FromArgb(8, 10, 14),
        };

        WebView2 web = new() { Dock = DockStyle.Fill };
        form.Controls.Add(web);

        form.Shown += async (_, _) =>
        {
            try
            {

                string userData = Path.Combine(AppContext.BaseDirectory, ".webview2");
                CoreWebView2Environment environment = await CoreWebView2Environment.CreateAsync(null, userData);
                await web.EnsureCoreWebView2Async(environment);

                CoreWebView2Settings settings = web.CoreWebView2.Settings;
                settings.IsStatusBarEnabled = false;
                settings.AreDefaultContextMenusEnabled = false;
                settings.AreDevToolsEnabled = true;
                settings.IsZoomControlEnabled = false;

                web.CoreWebView2.NavigationCompleted += async (_, _) =>
                {
                    try
                    {
                        string probe = await web.CoreWebView2.ExecuteScriptAsync(
                            "JSON.stringify({w:innerWidth,h:innerHeight,dpr:devicePixelRatio,app:(()=>{const r=document.getElementById('app').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})(),right:(()=>{const el=document.querySelector('.menu-right');if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,display:getComputedStyle(el).display}})(),cols:getComputedStyle(document.querySelector('.menu-screen')).gridTemplateColumns})");
                        File.AppendAllText(Path.Combine(AppContext.BaseDirectory, "viewport.log"), probe + Environment.NewLine);
                    }
                    catch (Exception error)
                    {
                        File.AppendAllText(Path.Combine(AppContext.BaseDirectory, "viewport.log"), "probe failed: " + error.Message + Environment.NewLine);
                    }
                };

                web.CoreWebView2.Navigate($"http://127.0.0.1:{port}/");
            }
            catch (Exception error)
            {
                MessageBox.Show(error.Message, "WebView2 初始化失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
                form.Close();
            }
        };

        form.FormClosed += (_, _) => KillQuietly(server);

        return form;
    }

    // ------------------------------------------------------------ 服务

    private static Process StartServer(string nodePath, string serverPath, string repoRoot, int port)
    {
        ProcessStartInfo start = new()
        {
            FileName = nodePath,
            Arguments = $"\"{serverPath}\" --port {port}",
            WorkingDirectory = repoRoot,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };

        Process server = Process.Start(start) ?? throw new InvalidOperationException("无法启动 node 服务。");
        Drain(server.StandardOutput);
        Drain(server.StandardError);
        return server;
    }

    private static void WaitForServer(int port, TimeSpan timeout)
    {
        DateTime deadline = DateTime.UtcNow + timeout;
        Exception? last = null;

        while (DateTime.UtcNow < deadline)
        {
            try
            {
                using HttpResponseMessage response = Http.GetAsync($"http://127.0.0.1:{port}/api/menu").GetAwaiter().GetResult();
                if (response.IsSuccessStatusCode) return;
            }
            catch (Exception error)
            {
                last = error;
            }

            Thread.Sleep(250);
        }

        throw new InvalidOperationException($"本地服务没有在 {timeout.TotalSeconds:0} 秒内就绪。{last?.Message}");
    }

    private static void Drain(StreamReader reader)
    {
        Thread thread = new(() =>
        {
            try { reader.ReadToEnd(); }
            catch { /* 进程退出时读失败是正常的 */ }
        })
        {
            IsBackground = true,
        };
        thread.Start();
    }

    private static void KillQuietly(Process? process)
    {
        try
        {
            if (process is { HasExited: false }) process.Kill(entireProcessTree: true);
        }
        catch
        {
            // 退出阶段收拾失败不影响用户。
        }
    }

    // ------------------------------------------------------------ 路径/配置

    private static string FindRepoRoot(string start)
    {
        DirectoryInfo? dir = new(start);
        while (dir != null)
        {
            if (File.Exists(Path.Combine(dir.FullName, "hosts", "web", "server.mjs"))) return dir.FullName;
            dir = dir.Parent;
        }

        throw new InvalidOperationException(
            $"找不到 storybook 根目录（应该在 hosts/web/server.mjs 的某一级父目录里）。当前目录：{start}");
    }

    private static string FindNode()
    {
        string[] candidates =
        [
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "nodejs", "node.exe"),
        ];

        foreach (string candidate in candidates)
        {
            if (File.Exists(candidate)) return candidate;
        }

        string? path = Environment.GetEnvironmentVariable("PATH");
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
                    // 忽略非法 PATH 项
                }
            }
        }

        throw new InvalidOperationException("找不到 node.exe。请安装 Node.js 24+，或把 node 加进 PATH。");
    }

    private static (int Width, int Height) ReadWindowSize(string desktopDirectory)
    {
        try
        {
            string file = Path.Combine(desktopDirectory, "window.json");
            if (!File.Exists(file)) return (DefaultWidth, DefaultHeight);

            using JsonDocument document = JsonDocument.Parse(File.ReadAllText(file));
            int width = document.RootElement.GetProperty("width").GetInt32();
            int height = document.RootElement.GetProperty("height").GetInt32();

            if (width < MinWidth || height < MinHeight || width > 4000 || height > 3000) {
                return (DefaultWidth, DefaultHeight);
            }

            return (width, height);
        }
        catch
        {
            return (DefaultWidth, DefaultHeight);
        }
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")]
    private static extern uint GetDpiForWindow(IntPtr hwnd);

    private static int FindFreePort()
    {
        TcpListener listener = new(IPAddress.Loopback, 0);
        listener.Start();
        int port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }
}
