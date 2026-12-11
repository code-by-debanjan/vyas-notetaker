param(
    [switch]$Build
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$isWindowsHost = [System.Runtime.InteropServices.RuntimeInformation]::IsOSPlatform([System.Runtime.InteropServices.OSPlatform]::Windows)
$isMacHost = [System.Runtime.InteropServices.RuntimeInformation]::IsOSPlatform([System.Runtime.InteropServices.OSPlatform]::OSX)
if (-not $isWindowsHost -and -not $isMacHost) {
    throw 'These helpers support Windows and macOS only.'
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

$nodeName = if ($isWindowsHost) { 'node.exe' } else { 'node' }
$npmName = if ($isWindowsHost) { 'npm.cmd' } else { 'npm' }
$rustcName = if ($isWindowsHost) { 'rustc.exe' } else { 'rustc' }
$cargoName = if ($isWindowsHost) { 'cargo.exe' } else { 'cargo' }
$node = Require-Command $nodeName 'Install Node.js 24 or newer.'
$npm = Require-Command $npmName 'Install Node.js with npm.'
$rustc = Require-Command $rustcName 'Install Rust stable through rustup (with the MSVC toolchain on Windows).'
$cargo = Require-Command $cargoName 'Install Rust stable through rustup (with the MSVC toolchain on Windows).'

$nodeVersion = (Invoke-Check $node @('--version')) -join ''
if ($nodeVersion -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt 24) {
    throw "Node.js 24 or newer is required; found $nodeVersion."
}
Invoke-Check $npm @('--version') | Out-Null
$rustInfo = (Invoke-Check $rustc @('--version', '--verbose')) -join "`n"
if ($isWindowsHost -and $rustInfo -notmatch '(?m)^host: x86_64-pc-windows-msvc\s*$') {
    throw 'An x64 Windows MSVC Rust host toolchain is required.'
}
if ($isMacHost -and $rustInfo -notmatch '(?m)^host: (aarch64|x86_64)-apple-darwin\s*$') {
    throw 'An Apple Silicon or Intel macOS Rust host toolchain is required.'
}
Invoke-Check $cargo @('--version') | Out-Null

if ($isWindowsHost) {
    $vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
    $compiler = Get-Command 'cl.exe' -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    $vsPath = $null
    if (Test-Path -LiteralPath $vswhere -PathType Leaf) {
        $vsPath = Invoke-Check $vswhere @('-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath')
    }
    if (-not $compiler -and -not $vsPath) {
        throw 'Install Visual Studio C++ Build Tools, including MSVC and the Windows SDK. See https://v2.tauri.app/start/prerequisites/.'
    }
} else {
    $pwshCommand = Get-Command 'pwsh' -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    $pwshMajor = 0
    if ($pwshCommand) {
        $pwshMajor = [int](Invoke-Check $pwshCommand.Source @('-NoProfile', '-Command', '$PSVersionTable.PSVersion.Major'))
    }
    if ($pwshMajor -lt 7) {
        Write-Host 'PowerShell 7 was not found. Installing it with Homebrew...'
        $brew = Require-Command 'brew' 'Install Homebrew from https://brew.sh, or install PowerShell 7 manually.'
        Invoke-Check $brew @('install', '--cask', 'powershell') | Out-Null
        $pwshCommand = Get-Command 'pwsh' -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        if (-not $pwshCommand) { throw 'PowerShell 7 installation finished, but pwsh is still not on PATH.' }
        $pwshMajor = [int](Invoke-Check $pwshCommand.Source @('-NoProfile', '-Command', '$PSVersionTable.PSVersion.Major'))
        if ($pwshMajor -lt 7) { throw "PowerShell 7 or newer is required; found major version $pwshMajor." }
    }
    Write-Host "PowerShell 7 check passed (pwsh at $($pwshCommand.Source))."

    $xcodeSelect = Require-Command 'xcode-select' 'Install the Xcode command line tools: xcode-select --install.'
    $xcrun = Require-Command 'xcrun' 'Install the Xcode command line tools: xcode-select --install.'
    Invoke-Check $xcodeSelect @('--print-path') | Out-Null
    Invoke-Check $xcrun @('--find', 'clang') | Out-Null
}

$manifest = Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
$packageNames = @()
if ($manifest.dependencies) { $packageNames += @($manifest.dependencies.PSObject.Properties.Name) }
if ($manifest.devDependencies) { $packageNames += @($manifest.devDependencies.PSObject.Properties.Name) }

$missingPackages = @(
    foreach ($packageName in $packageNames | Sort-Object -Unique) {
        $packagePath = Join-Path (Join-Path $root 'node_modules') $packageName
        if (-not (Test-Path -LiteralPath (Join-Path $packagePath 'package.json') -PathType Leaf)) {
            $packageName
        }
    }
)

if ($missingPackages.Count -gt 0) {
    Write-Host "Project dependencies are missing ($($missingPackages -join ', ')). Restoring from package-lock.json..."
    Push-Location -LiteralPath $root
    try {
        Invoke-Check $npm @('ci') | Out-Null
    } finally {
        Pop-Location
    }
}

if ($Build) {
    Invoke-Check $cargo @('audit', '--version') | Out-Null
}

if ($isWindowsHost) {
    Write-Host 'Prerequisite checks passed. WebView2 and the Windows SDK are also required; see https://v2.tauri.app/start/prerequisites/.'
} else {
    Write-Host 'Prerequisite checks passed. See https://v2.tauri.app/start/prerequisites/ for macOS requirements.'
}
