$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$root = Split-Path -Parent $PSScriptRoot
& (Join-Path $PSScriptRoot 'prerequisites.ps1')
Push-Location -LiteralPath $root
try {
    $npm = if ([System.Runtime.InteropServices.RuntimeInformation]::IsOSPlatform([System.Runtime.InteropServices.OSPlatform]::Windows)) { 'npm.cmd' } else { 'npm' }
& $npm run tauri dev
    if ($LASTEXITCODE -ne 0) { throw "Tauri development server failed with exit code $LASTEXITCODE." }
} finally {
    Pop-Location
}
