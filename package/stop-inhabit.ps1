# Stops everything start-inhabit.ps1 started (only Inhabit's own programs, found by their folder).
param([switch]$Quiet)
$app = $PSScriptRoot
$data = Join-Path $env:LOCALAPPDATA 'Inhabit'
$mine = Get-CimInstance Win32_Process | Where-Object {
    ($_.ExecutablePath -and $_.ExecutablePath.StartsWith($app, [StringComparison]::OrdinalIgnoreCase)) -or
    ($_.Name -eq 'msedge.exe' -and $_.CommandLine -like "*$data\tv-browser*")
}
foreach ($p in $mine) {
    if ($p.ProcessId -eq $PID) { continue }
    Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
    if (-not $Quiet) { Write-Host "  stopped $($p.Name)" }
}
