# Starts the whole demo on this PC: control server, Pixel Streaming signalling server, and Unreal
# rendering offscreen into the stream. Each runs in its own minimised window; close them to stop.
#   powershell -ExecutionPolicy Bypass -File tools\start-demo.ps1
# Then open  http://localhost:8080  (the room, on the TV)  and  http://localhost:8787  (the tablet).
# Needs: tools\setup.ps1 run once, control-server built (npm run build), the level built (unreal\README.md).
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$ue = if ($env:UE_ROOT) { $env:UE_ROOT } else { 'C:\Program Files\Epic Games\UE_5.7' }
$web = Join-Path $PSScriptRoot 'bin\ps-web\SignallingWebServer'
foreach ($need in @("$root\control-server\dist\server.js", "$web\dist\index.js", "$root\unreal\Content\Maps\Bathroom.umap")) {
    if (-not (Test-Path $need)) { throw "missing $need (see README.md, Run it)" }
}

Start-Process node -ArgumentList 'dist/server.js' -WorkingDirectory "$root\control-server" -WindowStyle Minimized
Start-Process node -ArgumentList 'dist/index.js --serve --http_root www --player_port 8080 --streamer_port 8888' `
    -WorkingDirectory $web -WindowStyle Minimized
Start-Process "$ue\Engine\Binaries\Win64\UnrealEditor.exe" -ArgumentList @(
    "`"$root\unreal\Inhabit.uproject`"", '-game', '-RenderOffscreen', '-ResX=1920', '-ResY=1080',
    '-PixelStreamingConnectionURL=ws://localhost:8888', '-nosplash', '-unattended')

Write-Host 'Starting (Unreal takes ~30 s). Room: http://localhost:8080   Tablet: http://localhost:8787'
