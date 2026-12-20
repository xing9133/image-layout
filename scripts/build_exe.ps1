$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Set-Location -LiteralPath $root
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$logs = Join-Path $root 'build-logs'
New-Item -ItemType Directory -Force -Path $logs | Out-Null
$log = Join-Path $logs "$stamp.log"
Start-Transcript -Path $log | Out-Null
$result = 1
function Invoke-BuildTool {
    param([string]$Executable, [string[]]$Arguments)
    # Windows PowerShell 5 treats redirected native stderr as ErrorRecords.
    # Cargo writes normal progress there, so check its exit code explicitly.
    $previousPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        & $Executable @Arguments 2>&1 | ForEach-Object { Write-Host "$_" }
        $toolExit = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previousPreference
    }
    if ($toolExit -ne 0) { throw "$Executable failed (exit $toolExit). See the build log above." }
}
try {
    Write-Host 'Building the local desktop source (no automatic Git reset or pull).'
    $cargo = Get-Command cargo.exe -ErrorAction SilentlyContinue
    if (!$cargo) {
        $cargoPath = Join-Path $env:USERPROFILE '.cargo\bin'
        $env:PATH = "$cargoPath;$env:PATH"
        $cargo = Get-Command cargo.exe -ErrorAction Stop
    }
    $python = Get-Command python.exe -ErrorAction Stop
    Invoke-BuildTool $python.Source @('-c', 'import sys; assert sys.version_info >= (3, 8)')
    Invoke-BuildTool $cargo.Source @('--version')
    if (!(Test-Path -LiteralPath (Join-Path $root 'src-tauri/Cargo.toml'))) {
        throw 'Desktop source missing. Use the desktop-tauri branch.'
    }

    # Preserve the previous generated assets; never recursively delete a computed path.
    $assets = Join-Path $root 'desktop-dist'
    if (Test-Path -LiteralPath $assets) {
        if ((Get-Item -LiteralPath $assets).Attributes -band [IO.FileAttributes]::ReparsePoint) {
            throw 'desktop-dist must not be a symlink or junction.'
        }
        $backup = Join-Path $root 'build-cache'
        New-Item -ItemType Directory -Force -Path $backup | Out-Null
        Move-Item -LiteralPath $assets -Destination (Join-Path $backup "desktop-dist-$stamp")
    }
    Invoke-BuildTool $python.Source @((Join-Path $PSScriptRoot 'prepare_desktop.py'))

    $cargoArgs = @('build', '--release', '--target', 'x86_64-pc-windows-msvc', '--manifest-path', 'src-tauri/Cargo.toml', '--target-dir', 'src-tauri/target')
    if (Test-Path -LiteralPath 'src-tauri/Cargo.lock') { $cargoArgs += '--locked' }
    Invoke-BuildTool $cargo.Source $cargoArgs
    $binary = Join-Path $root 'src-tauri/target/x86_64-pc-windows-msvc/release/scientific-figure.exe'
    if (!(Test-Path -LiteralPath $binary)) { throw 'Expected EXE not found.' }

    $out = Join-Path $root "dist/ScientificFigure-Windows-x64-$stamp"
    New-Item -ItemType Directory -Path $out | Out-Null
    Copy-Item -LiteralPath $binary -Destination (Join-Path $out 'ScientificFigure_Portable.exe')
    Copy-Item -LiteralPath 'LICENSE' -Destination (Join-Path $out 'LICENSE.txt')
    Copy-Item -LiteralPath 'docs/desktop-zh.md' -Destination $out
    Copy-Item -LiteralPath 'docs/build-exe-zh.md' -Destination $out
    Copy-Item -LiteralPath 'src-tauri/Cargo.lock' -Destination $out
    Copy-Item -LiteralPath 'desktop-dist/desktop-source-manifest.json' -Destination $out
    $exe = Join-Path $out 'ScientificFigure_Portable.exe'
    $hash = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash.ToLowerInvariant()
    "$hash  ScientificFigure_Portable.exe" | Set-Content -LiteralPath (Join-Path $out 'SHA256SUMS.txt') -Encoding ASCII
    Write-Host "`nSUCCESS: $exe" -ForegroundColor Green
    Write-Host "Build log: $log"
    Write-Host 'Runtime requirement: Microsoft Edge WebView2. No Python or Rust needed on the destination PC.'
    $result = 0
} catch {
    Write-Host "`nBUILD FAILED: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "Build log: $log"
} finally {
    Stop-Transcript | Out-Null
}
exit $result
