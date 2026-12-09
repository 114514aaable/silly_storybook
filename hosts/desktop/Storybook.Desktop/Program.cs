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
///   1. 找 node.exe，起 hosts/web/server.mjs（随机空闲端口）；
///   2. 等 /api/menu 返回 200；
///   3. 开一个窗口（默认 1280×800，可缩放），WebView2 指到本地页面；
///   4. 关窗口时把当前大小写回 window.json，并杀掉 node。
///
/// 页面自己负责“背景铺满窗口 + UI 固定 1440×900 等比缩放”，壳不管布局。
/// </summary>
internal static class Program
{
    private const int DefaultWidth = 1280;
    private const int DefaultHeight = 800;
    private const int MinWidth = 1024;
    private const int MinHeight = 640;

    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(2) };

    [STAThread]
    private static void Main()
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
        string desktopDir = Path.Combine(repoRoot, "hosts", "desktop");
        string nodePath = FindNode();

        (int width, int height) = ReadWindowSize(desktopDir);
        int port = FindFreePort();

        Process server = StartServer(nodePath, serverPath, repoRoot, port);
        try
        {
            WaitForServer(port, TimeSpan.FromSeconds(25));
            Application.Run(CreateWindow(port, width, height, server, desktopDir));
        }
        finally
        {
            KillQuietly(server);
        }
    }

    // ------------------------------------------------------------ 窗口

    private static Form CreateWindow(int port, int width, int height, Process server, string desktopDir)
    {
        Form form = new()
        {
            Text = "酒馆的一夜",
            StartPosition = FormStartPosition.CenterScreen,
            MinimumSize = new Size(MinWidth, MinHeight),
            BackColor = Color.FromArgb(8, 10, 14),
        };

        WebView2 web = new() { Dock = DockStyle.Fill };
        form.Controls.Add(web);

        form.Shown += async (_, _) =>
        {
            // MinimumSize 只挡“拉太小”，不负责“默认多大”——这里给一个初始尺寸。
            ApplyDefaultBounds(form, width, height);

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

                web.CoreWebView2.NavigationCompleted += (_, completed) =>
                {
                    if (completed.IsSuccess) return;

                    form.Text = "酒馆的一夜 · 加载失败";
                    MessageBox.Show(
                        $"页面加载失败：{completed.WebErrorStatus}\n\n本地服务地址：http://127.0.0.1:{port}/\n" +
                        "如果反复出现，把这个错误码发给我。",
                        "Storybook",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                };

                web.CoreWebView2.Navigate($"http://127.0.0.1:{port}/");
            }
            catch (Exception error)
            {
                MessageBox.Show(error.Message, "WebView2 初始化失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
                form.Close();
            }
        };

        form.FormClosed += (_, _) =>
        {
            SaveWindowSize(desktopDir, form);
            KillQuietly(server);
        };

        return form;
    }

    private static void ApplyDefaultBounds(Form form, int width, int height)
    {
        // width/height 是逻辑像素；WinForms 的 Bounds 走物理像素，按 DPI 换算一次。
        float scale = GetDpiForWindow(form.Handle) / 96f;
        Rectangle work = Screen.FromControl(form).WorkingArea;

        int targetWidth = Math.Clamp((int)Math.Round(width * scale), MinWidth, Math.Max(MinWidth, work.Width - 80));
        int targetHeight = Math.Clamp((int)Math.Round(height * scale), MinHeight, Math.Max(MinHeight, work.Height - 80));

        form.Bounds = new Rectangle(
            work.Left + ((work.Width - targetWidth) / 2),
            work.Top + ((work.Height - targetHeight) / 2),
            targetWidth,
            targetHeight);
    }

    private static void SaveWindowSize(string desktopDir, Form form)
    {
        try
        {
            Rectangle bounds = form.WindowState == FormWindowState.Normal ? form.Bounds : form.RestoreBounds;
            if (bounds.Width < MinWidth || bounds.Height < MinHeight) return;

            // 存回逻辑像素，下次 ApplyDefaultBounds 再乘回去。
            float scale = GetDpiForWindow(form.Handle) / 96f;
            int logicalWidth = (int)Math.Round(bounds.Width / scale);
            int logicalHeight = (int)Math.Round(bounds.Height / scale);

            string json = $"{{\n  \"width\": {logicalWidth},\n  \"height\": {logicalHeight}\n}}\n";
            File.WriteAllText(Path.Combine(desktopDir, "window.json"), json);
        }
        catch
        {
            // 记不住大小不影响使用。
        }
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
                using HttpResponseMessage response = Http
                    .GetAsync($"http://127.0.0.1:{port}/api/menu")
                    .GetAwaiter()
                    .GetResult();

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
            try
            {
                reader.ReadToEnd();
            }
            catch
            {
                // 进程结束时读失败是正常的。
            }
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
                    // 忽略非法 PATH 项。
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
