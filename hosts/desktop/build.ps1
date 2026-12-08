# 构建 Storybook 桌面启动器（零依赖：用 Windows 自带的 .NET Framework 编译器）
#
#   pwsh -File storybook/hosts/desktop/build.ps1
#
# 产物：storybook/hosts/desktop/Storybook.exe
# 它只是一个启动器：需要本机有 Node.js 24+ 和 Microsoft Edge（Win10/11 自带）。

$ErrorActionPreference = 'Stop'

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'

if (-not (Test-Path -LiteralPath $csc)) {
    throw "找不到 csc.exe（.NET Framework 4.x 缺失）：$csc"
}

$source = Join-Path $here 'StorybookLauncher.cs'
$output = Join-Path $here 'Storybook.exe'

& $csc /nologo /codepage:65001 /target:winexe /out:$output /reference:System.Windows.Forms.dll /reference:System.Management.dll $source

if ($LASTEXITCODE -ne 0) {
    throw "编译失败（csc 退出码 $LASTEXITCODE）"
}

Get-Item -LiteralPath $output | Select-Object FullName, Length
