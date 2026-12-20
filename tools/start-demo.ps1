# Starts the whole demo on this PC: control server, Pixel Streaming signalling server, Unreal
# rendering offscreen into the stream, an HTTPS tunnel so a phone can use the tablet page with
# its microphone, and the room display (intro video, then the live room) full-screen in Edge.
# Stop it all with tools\stop-demo.ps1.
#   powershell -ExecutionPolicy Bypass -File tools\start-demo.ps1 [-NoTv] [-Codec AV1|H264|VP8] [-Dx11]
# Room (TV): http://localhost:8787/tv   Tablet on this PC: http://localhost:8787   Phone: the printed https link.
# Needs: tools\setup.ps1 run once, control-server and tablet built (npm run build in each), the level built
# (unreal\README.md).
param(
    [switch]$NoTv,  # don't open the full-screen room display on this PC
    # The stream's video encoder. AV1 by default: Pixel Streaming's default, H.264, leaks memory while someone
    # watches (~1.5 GB a minute per viewer) until Unreal dies and every screen shows "no streamers available".
    # A card that can't encode AV1 (before RTX 40, e.g. this PC's Quadro P6000) makes Unreal fall back to VP8 by
    # itself (software: more CPU, memory flat). Measured 2026-12-10, driver 582.99.
    [ValidateSet('AV1', 'H264', 'VP8')][string]$Codec = 'AV1',
    # Render with Direct3D 11 instead of the project's Direct3D 12. Only with -Codec H264 on a Pascal card
    # (GTX 10xx, Quadro P6000), where Direct3D 11 stops the H.264 leak; Lumen lighting looks visibly worse.
    [switch]$Dx11
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$bin = Join-Path $PSScriptRoot 'bin'
$ue = if ($env:UE_ROOT) { $env:UE_ROOT } else { 'C:\Program Files\Epic Games\UE_5.7' }
$web = Join-Path $bin 'ps-web\SignallingWebServer'
foreach ($need in @("$root\control-server\dist\main.js", "$root\tablet\dist\index.html", "$root\tablet\dist\tv.html", "$web\dist\index.js", "$root\unreal\Content\Maps\Bathroom.umap", "$bin\cloudflared.exe")) {
    if (-not (Test-Path $need)) { throw "missing $need (see README.md, Run it)" }
}

# The picture server's web port: 8080, or the next free one when another program on this PC already uses it (the room
# would not show otherwise). The control server reads it from STREAM_PORT, so this comes before it starts.
$playerPort = 8080
while (Get-NetTCPConnection -State Listen -LocalPort $playerPort -ErrorAction SilentlyContinue) { $playerPort++ }
$env:STREAM_PORT = $playerPort
Start-Process node -ArgumentList 'dist/main.js' -WorkingDirectory "$root\control-server" -WindowStyle Minimized
Start-Process node -ArgumentList "dist/index.js --serve --http_root www --player_port $playerPort --streamer_port 8888 --peer_options_file `"$PSScriptRoot\stream-peer-options.json`"" `
    -WorkingDirectory $web -WindowStyle Minimized
$started = Get-Date
$ueArgs = @("`"$root\unreal\Inhabit.uproject`"", '-game', '-RenderOffscreen', '-ResX=1920', '-ResY=1080',
    '-PixelStreamingConnectionURL=ws://localhost:8888', '-nosplash', '-unattended', "-PixelStreamingEncoderCodec=$Codec")
if ($Dx11) { $ueArgs += '-dx11' }
Start-Process "$ue\Engine\Binaries\Win64\UnrealEditor.exe" -ArgumentList $ueArgs

# Quick tunnel: no account, a new random https://*.trycloudflare.com link each start. Anyone with the link
# can use the tablet page while this runs. cloudflared prints the link to stderr.
$log = Join-Path $bin 'cloudflared.log'
Remove-Item $log -ErrorAction SilentlyContinue
Start-Process "$bin\cloudflared.exe" -ArgumentList 'tunnel', '--no-autoupdate', '--url', 'http://localhost:8787' `
    -RedirectStandardError $log -WindowStyle Hidden
$url = $null
for ($i = 0; $i -lt 40 -and -not $url; $i++) {
    Start-Sleep 1
    if (Test-Path $log) { $url = (Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1).Matches.Value }
}

Write-Host ''
Write-Host 'Starting (Unreal takes ~30 s).'
Write-Host "  Room (TV):        http://localhost:8787/tv  (intro, then the room; raw stream: http://localhost:$playerPort)"
Write-Host '  Tablet, this PC:  http://localhost:8787'
if ($url) {
    try { Set-Clipboard $url } catch { }  # best effort: another program may be holding the clipboard
    Write-Host "  Phone (with mic): $url"
    Write-Host "  TV anywhere:      $url/tv   (a TV or laptop in another city: Chrome or Edge)"
} else {
    Write-Warning "No tunnel link yet; check $log"
}

# Room display: once Unreal is streaming, open /tv full-screen in Edge with its own profile, where
# sound may autoplay (normal browsers need a click first). F11 or Alt+F4 leaves it.
if (-not $NoTv) {
    $ueLog = "$root\unreal\Saved\Logs\Inhabit.log"
    for ($i = 0; $i -lt 90; $i++) {
        Start-Sleep 1
        $f = Get-Item $ueLog -ErrorAction SilentlyContinue
        if ($f -and $f.CreationTime -gt $started -and (Select-String -Path $ueLog -Pattern 'Local participant joined' -Quiet)) { break }
    }
    $edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
    if (Test-Path $edge) {
        Start-Process $edge -ArgumentList @('--app=http://localhost:8787/tv', '--start-fullscreen', '--autoplay-policy=no-user-gesture-required',
            "--user-data-dir=$bin\tv-browser", '--no-first-run', '--no-default-browser-check')
        Write-Host '  Room display opened full-screen (F11 or Alt+F4 to leave).'
    } else {
        Write-Warning 'Edge not found: open http://localhost:8787/tv yourself (sound needs one click there).'
    }
}
