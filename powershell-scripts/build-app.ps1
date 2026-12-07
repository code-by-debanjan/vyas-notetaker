param(
    [string]$Version
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$root = Split-Path -Parent $PSScriptRoot
& (Join-Path $PSScriptRoot 'prerequisites.ps1') -Build
$isWindowsHost = [System.Runtime.InteropServices.RuntimeInformation]::IsOSPlatform([System.Runtime.InteropServices.OSPlatform]::Windows)
$npm = if ($isWindowsHost) { 'npm.cmd' } else { 'npm' }
$platformName = if ($isWindowsHost) { 'Windows' } else { 'macOS' }
$packageScript = if ($isWindowsHost) { 'package:windows' } else { 'package:macos' }

if (-not $Version) {
    $current = (Get-Content -LiteralPath (Join-Path (Join-Path $root 'src-tauri') 'tauri.conf.json') -Raw | ConvertFrom-Json).version
    $Version = Read-Host "Version (major.minor.patch; current $current)"
    if (-not $Version) { $Version = $current }
}
if ($Version -notmatch '^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$' -or
    [decimal]$Matches[1] -gt 255 -or [decimal]$Matches[2] -gt 255 -or [decimal]$Matches[3] -gt 65535) {
    throw 'Version must be major.minor.patch without leading zeros; MSI limits are 255.255.65535.'
}

$output = Join-Path (Join-Path $root 'artifacts') "vyas-notetaker_$Version"
if (Test-Path -LiteralPath $output) { throw "Output already exists: $output. Move it before building again." }

Push-Location -LiteralPath $root
try {
    Write-Host "Synchronizing project versions to $Version..."
    & $npm run release:version -- $Version
    if ($LASTEXITCODE -ne 0) { throw "Version synchronization failed with exit code $LASTEXITCODE." }

    Write-Host "Running local validation and building $platformName installers..."
    & $npm run $packageScript
    if ($LASTEXITCODE -ne 0) { throw "$platformName packaging failed with exit code $LASTEXITCODE." }

    $bundle = Join-Path (Join-Path (Join-Path (Join-Path $root 'src-tauri') 'target') 'release') 'bundle'
    $checksumFile = Join-Path $bundle 'SHA256SUMS.txt'
    $entries = Get-Content -LiteralPath $checksumFile
    $installers = @()
    $extensions = if ($isWindowsHost) { @('.exe', '.msi') } else { @('.dmg') }
    foreach ($extension in $extensions) {
        $matches = @($entries | Where-Object {
            $_ -match '^([a-f0-9]{64})  (.+)$' -and
            [IO.Path]::GetExtension($Matches[2]).ToLowerInvariant() -eq $extension -and
            [IO.Path]::GetFileName($Matches[2]).Contains("_${Version}_")
        })
        if ($matches.Count -ne 1) { throw "Expected one freshly built $extension installer for $Version in $checksumFile." }
        $null = $matches[0] -match '^([a-f0-9]{64})  (.+)$'
        $expectedHash = $Matches[1]
        $file = Join-Path $bundle $Matches[2]
        if (-not (Test-Path -LiteralPath $file -PathType Leaf) -or
            (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $expectedHash) {
            throw "Installer checksum verification failed: $file"
        }
        $installers += $file
    }

    New-Item -ItemType Directory -Path $output | Out-Null
    foreach ($installer in $installers) { Copy-Item -LiteralPath $installer -Destination $output }
    if ($isWindowsHost) {
        $release = Join-Path $root 'src-tauri\target\release'
        $exe = Join-Path $release 'vyas-notetaker.exe'
        if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) { throw "Portable executable not found: $exe" }
        $stage = Join-Path $output "vyas-notetaker_${Version}_windows_x64"
        New-Item -ItemType Directory -Path $stage | Out-Null
        Copy-Item -LiteralPath $exe -Destination $stage
        Copy-Item -LiteralPath (Join-Path $root 'src-tauri\resources') -Destination $stage -Recurse
        Copy-Item -LiteralPath (Join-Path $root 'LICENSE') -Destination $stage
        Get-ChildItem -LiteralPath $release -Filter '*.dll' -File | Copy-Item -Destination $stage
        Set-Content -LiteralPath (Join-Path $stage 'README.txt') -Value 'Unsigned portable Windows build. Requires Microsoft Edge WebView2.' -Encoding ASCII
        $archive = Join-Path $output "vyas-notetaker_${Version}_windows_x64.zip"
        Compress-Archive -LiteralPath $stage -DestinationPath $archive
    }

    $packages = @(Get-ChildItem -LiteralPath $output -File | Sort-Object Name)
    $checksums = foreach ($package in $packages) {
        $hash = (Get-FileHash -LiteralPath $package.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
        "$hash  $($package.Name)"
    }
    Set-Content -LiteralPath (Join-Path $output 'SHA256SUMS.txt') -Value $checksums -Encoding ASCII
    Write-Host "$platformName packages and checksums created in $output"
    Write-Warning 'These development packages are unsigned and have not passed clean-machine acceptance.'
} finally {
    Pop-Location
}
