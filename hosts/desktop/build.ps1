# 构建 WebView2 桌面壳（需要 .NET 10 SDK；WebView2 Runtime 由 Windows 自带或单独安装）
#
#   pwsh -File storybook/hosts/desktop/build.ps1
#
# 产物：storybook/hosts/desktop/dist/Storybook.exe（以及同目录的运行时依赖）

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$project = Join-Path $here 'Storybook.Desktop/Storybook.Desktop.csproj'
$out = Join-Path $here 'dist'

if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
    throw '找不到 dotnet。请安装 .NET 10 SDK。'
}

Get-Process -Name Storybook -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

dotnet publish $project -c Release -r win-x64 --self-contained false -o $out
Write-Host "built: $out\Storybook.exe"