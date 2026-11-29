# Starts Inhabit on this PC: the control server, the picture-streaming server, the 3D room, the phone link,
# and the room display full-screen. This window shows the phone link; closing it stops everything.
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
Start-Process $node -ArgumentList 'dist/server.js' -WorkingDirectory (Join-Path $app 'control-server') -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logs 'server.log') -RedirectStandardError (Join-Path $logs 'server-errors.log')
Start-Process $node -ArgumentList "dist/index.js --serve --http_root www --player_port 8080 --streamer_port 8888 --peer_options_file `"$app\tools\stream-peer-options.json`"" `
    -WorkingDirectory (Join-Path $app 'tools\bin\ps-web\SignallingWebServer') -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logs 'stream.log') -RedirectStandardError (Join-Path $logs 'stream-errors.log')
Start-Process (Join-Path $app 'unreal\Inhabit.exe') -ArgumentList @(
    '-RenderOffscreen', '-ResX=1920', '-ResY=1080', '-PixelStreamingConnectionURL=ws://localhost:8888', '-nosplash', '-unattended')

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
Read-Host '  Press Enter here to stop Inhabit'
& (Join-Path $app 'stop-inhabit.ps1')
