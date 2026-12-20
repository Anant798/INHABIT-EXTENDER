# Starts Inhabit on this PC: the control server, the picture-streaming server, the 3D room, the phone link,
# and the room display full-screen. This window shows the phone link; closing it stops everything. While it runs,
# it restarts the 3D room if the room closes or loses its picture link (the watchdog at the end).
# (The packaged counterpart of tools\start-demo.ps1; installed by setup.ps1, run from the desktop icon.)
$ErrorActionPreference = 'Stop'
$app = $PSScriptRoot
$data = Join-Path $env:LOCALAPPDATA 'Inhabit'
$logs = Join-Path $data 'logs'
New-Item -ItemType Directory -Force $logs | Out-Null
# Any error: say it, keep it in logs\start-errors.log, and keep this window open (it would otherwise just vanish).
trap {
    "$(Get-Date -Format s)  $_`n$($_.InvocationInfo.PositionMessage)" | Out-File (Join-Path $logs 'start-errors.log') -Append
    Write-Host "`n  Inhabit could not start: $_" -ForegroundColor Red
    Read-Host '  Press Enter to close'
    exit 1
}
$host.UI.RawUI.WindowTitle = 'Inhabit'
Write-Host ''
Write-Host '  inhabit' -ForegroundColor White
Write-Host '  Starting... (about a minute)' -ForegroundColor Gray

& (Join-Path $app 'stop-inhabit.ps1') -Quiet  # anything left from an earlier run

$node = Join-Path $app 'node\node.exe'
$env:INHABIT_TOOLS = Join-Path $app 'tools'
$env:FFMPEG_BIN = Join-Path $app 'ffmpeg\ffmpeg.exe'
# The picture server's web port: 8080, or the next free one when another program on this PC already uses it (the room
# would not show otherwise). The control server reads it from STREAM_PORT, so this comes before it starts.
$playerPort = 8080
while (Get-NetTCPConnection -State Listen -LocalPort $playerPort -ErrorAction SilentlyContinue) { $playerPort++ }
$env:STREAM_PORT = $playerPort
Start-Process $node -ArgumentList 'dist/main.js' -WorkingDirectory (Join-Path $app 'control-server') -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logs 'server.log') -RedirectStandardError (Join-Path $logs 'server-errors.log')
Start-Process $node -ArgumentList "dist/index.js --serve --http_root www --player_port $playerPort --streamer_port 8888 --peer_options_file `"$app\tools\stream-peer-options.json`"" `
    -WorkingDirectory (Join-Path $app 'tools\bin\ps-web\SignallingWebServer') -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logs 'stream.log') -RedirectStandardError (Join-Path $logs 'stream-errors.log')
# AV1: Pixel Streaming's default, H.264, leaked ~1.4 GB a minute while the room was watched, until Windows ran out
# of memory. A card that can't encode AV1 (before RTX 40) makes the room fall back to VP8 by itself (more CPU).
function Start-Room {
    Start-Process (Join-Path $app 'unreal\Inhabit.exe') -ArgumentList @(
        '-RenderOffscreen', '-ResX=1920', '-ResY=1080', '-PixelStreamingConnectionURL=ws://localhost:8888', '-nosplash', '-unattended',
        '-PixelStreamingEncoderCodec=AV1')
}
Start-Room

# The phone link: a Cloudflare quick tunnel, a new random https address each start (phones only allow the
# microphone on https).
$tunnelLog = Join-Path $logs 'tunnel.log'
Remove-Item $tunnelLog -ErrorAction SilentlyContinue
Start-Process (Join-Path $app 'tools\bin\cloudflared.exe') -ArgumentList 'tunnel', '--no-autoupdate', '--url', 'http://localhost:8787' `
    -RedirectStandardError $tunnelLog -WindowStyle Hidden
$url = $null
for ($i = 0; $i -lt 45 -and -not $url; $i++) {
    Start-Sleep 1
    if (Test-Path $tunnelLog) { $url = (Select-String -Path $tunnelLog -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1).Matches.Value }
}

# The room display, once the 3D room has had time to start: full-screen, sound allowed.
Start-Sleep 12
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
Start-Process $edge -ArgumentList @('--app=http://localhost:8787/tv', '--start-fullscreen', '--autoplay-policy=no-user-gesture-required',
    "--user-data-dir=$data\tv-browser", '--no-first-run', '--no-default-browser-check')

Clear-Host
Write-Host ''
Write-Host '  inhabit is running' -ForegroundColor White
Write-Host ''
if ($url) {
    # Best effort: Windows refuses while another program holds the clipboard, and that mustn't stop Inhabit.
    $copied = $true
    try { Set-Clipboard $url } catch { $copied = $false }
    Write-Host ('  Open this on the phone or tablet' + $(if ($copied) { ' (copied to the clipboard):' } else { ':' })) -ForegroundColor Gray
    Write-Host "    $url" -ForegroundColor Yellow
    Write-Host '  The room on a TV or laptop anywhere (Chrome or Edge):' -ForegroundColor Gray
    Write-Host "    $url/tv" -ForegroundColor Yellow
} else {
    Write-Host '  No internet link for the phone yet (is the PC online?). On this PC: http://localhost:8787' -ForegroundColor Yellow
}
Write-Host ''
Write-Host '  Room display: full screen on this PC (F11 or Alt+F4 to leave it).' -ForegroundColor Gray
Write-Host ''
Write-Host '  Press Enter here to stop Inhabit'

# Watchdog. Once the 3D room lost its link to the picture server after 13 minutes and never came back, so every
# screen, here and on the link, went blank while everything else kept running. If the room closes, or has no link
# for 20 s, it is started again (the control server gives it the current design); logs\watchdog.log says which.
$streamLog = Join-Path $logs 'stream.log'
$graceUntil = (Get-Date).AddSeconds(60)  # the room's first start
$lostSince = $null
while ($true) {
    if ([Console]::KeyAvailable -and [Console]::ReadKey($true).Key -eq 'Enter') { break }
    Start-Sleep 1
    if ((Get-Date) -lt $graceUntil) { continue }
    $alive = [bool](Get-Process 'Inhabit-Win64-Shipping' -ErrorAction SilentlyContinue)
    $last = (Select-String -Path $streamLog -Pattern 'New streamer connection|Streamer .* disconnected' -ErrorAction SilentlyContinue |
            Select-Object -Last 1).Line
    if ($alive -and $last -notmatch 'disconnected') { $lostSince = $null; continue }
    if (-not $lostSince) { $lostSince = Get-Date }
    if (((Get-Date) - $lostSince).TotalSeconds -lt 20) { continue }
    "$(Get-Date -Format s)  3D room restarted: " + $(if ($alive) { 'it had lost the picture server' } else { 'it had closed' }) |
        Out-File (Join-Path $logs 'watchdog.log') -Append
    Get-Process 'Inhabit-Win64-Shipping', 'Inhabit' -ErrorAction SilentlyContinue | Stop-Process -Force
    Start-Sleep 2
    Start-Room
    $graceUntil = (Get-Date).AddSeconds(60)
    $lostSince = $null
}
& (Join-Path $app 'stop-inhabit.ps1')
