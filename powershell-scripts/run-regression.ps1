param(
    [switch]$SkipRust,
    [string]$Grep
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$root = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $root
try {
    $windows = [System.Runtime.InteropServices.RuntimeInformation]::IsOSPlatform([System.Runtime.InteropServices.OSPlatform]::Windows)
    $npm = if ($windows) { 'npm.cmd' } else { 'npm' }
    $npx = if ($windows) { 'npx.cmd' } else { 'npx' }

    Write-Host '==> Type check' -ForegroundColor Cyan
    & $npx tsc --noEmit
    if ($LASTEXITCODE -ne 0) { throw "Type check failed with exit code $LASTEXITCODE." }

    Write-Host '==> Unit tests (vitest)' -ForegroundColor Cyan
    & $npm test
    if ($LASTEXITCODE -ne 0) { throw "Unit tests failed with exit code $LASTEXITCODE." }

    Write-Host '==> Browser regression tests (Playwright)' -ForegroundColor Cyan
    & $npx playwright install chromium
    if ($LASTEXITCODE -ne 0) { throw "Playwright browser install failed with exit code $LASTEXITCODE." }
    $playwrightArgs = @('playwright', 'test')
    if ($Grep) { $playwrightArgs += @('--grep', $Grep) }
    & $npx @playwrightArgs
    if ($LASTEXITCODE -ne 0) { throw "Regression tests failed with exit code $LASTEXITCODE. Report: test-results\e2e-report\index.html" }

    if (-not $SkipRust) {
        Write-Host '==> Rust backend tests (cargo)' -ForegroundColor Cyan
        Push-Location -LiteralPath (Join-Path $root 'src-tauri')
        try {
            & cargo test --lib
            if ($LASTEXITCODE -ne 0) { throw "Rust tests failed with exit code $LASTEXITCODE." }
        } finally {
            Pop-Location
        }
    }

    Write-Host 'All regression checks passed.' -ForegroundColor Green
} finally {
    Pop-Location
}
