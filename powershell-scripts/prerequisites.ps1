param(
    [switch]$Build
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
    throw 'These helpers are intended for Windows.'
}

$root = Split-Path -Parent $PSScriptRoot

function Require-Command {
    param([string]$Name, [string]$Hint)
    $command = Get-Command $Name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $command) { throw "$Name was not found. $Hint" }
    return $command.Source
}

function Invoke-Check {
    param([string]$Program, [string[]]$Arguments)
    $output = & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE." }
    return $output
}

$node = Require-Command 'node.exe' 'Install Node.js 24 or newer.'
$npm = Require-Command 'npm.cmd' 'Install Node.js with npm.'
$rustc = Require-Command 'rustc.exe' 'Install Rust stable with the MSVC toolchain.'
$cargo = Require-Command 'cargo.exe' 'Install Rust stable with the MSVC toolchain.'

$nodeVersion = (Invoke-Check $node @('--version')) -join ''
if ($nodeVersion -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt 24) {
    throw "Node.js 24 or newer is required; found $nodeVersion."
}
Invoke-Check $npm @('--version') | Out-Null
$rustInfo = (Invoke-Check $rustc @('--version', '--verbose')) -join "`n"
if ($rustInfo -notmatch '(?m)^host: x86_64-pc-windows-msvc\s*$') {
    throw 'An x64 Windows MSVC Rust host toolchain is required.'
}
Invoke-Check $cargo @('--version') | Out-Null

$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
$compiler = Get-Command 'cl.exe' -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
$vsPath = $null
if (Test-Path -LiteralPath $vswhere -PathType Leaf) {
    $vsPath = Invoke-Check $vswhere @('-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath')
}
if (-not $compiler -and -not $vsPath) {
    throw 'Install Visual Studio C++ Build Tools, including MSVC and the Windows SDK. See https://v2.tauri.app/start/prerequisites/.'
}

if (-not (Test-Path -LiteralPath (Join-Path $root 'node_modules\@tauri-apps\cli') -PathType Container)) {
    throw "Project dependencies are missing. Run npm ci in $root."
}

if ($Build) {
    Invoke-Check $cargo @('audit', '--version') | Out-Null
}

Write-Host 'Prerequisite checks passed. WebView2 and the Windows SDK are also required; see https://v2.tauri.app/start/prerequisites/.'
