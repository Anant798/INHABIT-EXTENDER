# Stops everything start-inhabit.ps1 started (only Inhabit's own programs, found by their folder).
param([switch]$Quiet)
$app = $PSScriptRoot
$data = Join-Path $env:LOCALAPPDATA 'Inhabit'
$mine = Get-CimInstance Win32_Process | Where-Object {
    ($_.ExecutablePath -and $_.ExecutablePath.StartsWith($app, [StringComparison]::OrdinalIgnoreCase)) -or
    ($_.Name -eq 'msedge.exe' -and $_.CommandLine -like "*$data\tv-browser*") -or
    ($_.Name -eq 'powershell.exe' -and $_.CommandLine -like "*$app\start-inhabit.ps1*")  # an earlier start window (not this one: $PID)
}
$ids = @()
foreach ($p in $mine) {
    if ($p.ProcessId -eq $PID) { continue }
    Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
    $ids += $p.ProcessId
    if (-not $Quiet) { Write-Host "  stopped $($p.Name)" }
}
# Wait until they have really gone: a restart right after reopens their log files, which stay locked until then.
if ($ids) { Wait-Process -Id $ids -Timeout 15 -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 500 }
