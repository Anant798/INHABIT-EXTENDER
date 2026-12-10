# Builds the client download: E:\Projects\Inhabit\Package\Inhabit-Setup.zip
# Needs the packaged room first (RunUAT BuildCookRun Shipping into ..\Package\Unreal, see README "Client package")
# and the control server and the pages built (npm run build in control-server and in tablet). No source code goes
# in: the server as compiled JavaScript, the pages as Vite's build, the room as cooked .pak files.
#   powershell -ExecutionPolicy Bypass -File tools\make-package.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$out = Join-Path (Split-Path $root) 'Package'
$stage = Join-Path $out 'Inhabit'
$app = Join-Path $stage 'app'
$ue = Join-Path $out 'Unreal\Windows'
$node = (Get-Command node).Source
$ffmpeg = (Get-Command ffmpeg).Source
foreach ($need in @("$ue\Inhabit.exe", "$root\control-server\dist\main.js", "$root\tablet\dist\index.html", "$root\tablet\dist\tv.html")) { if (-not (Test-Path $need)) { throw "missing $need" } }

Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
function Copy-Tree($from, $to, [string[]]$skip = @()) {
    robocopy $from $to /E /NFL /NDL /NJH /NJS /NP /XD @skip | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "copy $from failed ($LASTEXITCODE)" }
}
Copy-Tree $ue "$app\unreal"
Copy-Tree "$root\control-server\dist" "$app\control-server\dist"
Get-ChildItem "$app\control-server\dist" -Recurse -Filter '*test*' | Remove-Item  # tests stay at home
Copy-Item "$root\control-server\package.json", "$root\control-server\package-lock.json" -Destination "$app\control-server"
npm ci --omit=dev --no-audit --no-fund --prefix "$app\control-server"  # the server's runtime packages (express, ws, pino, ajv), from the lockfile
if ($LASTEXITCODE) { throw "npm ci failed ($LASTEXITCODE)" }
New-Item -ItemType Directory -Force "$app\control-server\src\catalogue" | Out-Null
Copy-Item "$root\control-server\src\catalogue\catalogue.json", "$root\control-server\src\catalogue\mockups.json" -Destination "$app\control-server\src\catalogue"
Copy-Tree "$root\schema" "$app\schema"  # the message contract: the server checks against it at start-up
Copy-Tree "$root\tablet\assets" "$app\tablet\assets"  # videos, models, the plan's scripts and geometry
Copy-Tree "$root\tablet\dist" "$app\tablet\dist"  # the built phone and TV pages (no source, no node_modules)
Copy-Tree "$root\tools\models" "$app\tools\models"
Copy-Tree "$root\tools\bin" "$app\tools\bin" @('tv-browser', '__pycache__')  # bin\python: the floor-plan reader's Python + torch
Copy-Tree "$root\tools\floorplan" "$app\tools\floorplan" @('__pycache__')  # needs tools\models\xplor-best.pt
Copy-Tree "$root\tools\headtrack" "$app\tools\headtrack" @('__pycache__')  # needs tools\models\face_detection_yunet_2023mar.onnx
Get-ChildItem "$app\tools\floorplan", "$app\tools\headtrack" -Filter 'test_*.py' | Remove-Item  # tests stay at home
Copy-Item "$root\tools\stream-peer-options.json" "$app\tools"  # STUN relays: the room's picture across the internet
Remove-Item "$app\tools\bin\*.log" -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$app\node", "$app\ffmpeg" | Out-Null
Copy-Item $node "$app\node\node.exe"
Copy-Item $ffmpeg "$app\ffmpeg\ffmpeg.exe"
Copy-Item "$root\package\start-inhabit.ps1", "$root\package\stop-inhabit.ps1", "$root\package\inhabit.ico" -Destination $app
Copy-Item "$root\package\setup.ps1" $stage
# Which build this is: setup shows it, and the next setup names it when it removes it.
Set-Content "$app\version.txt" -Encoding ascii -Value ("{0} ({1})" -f (Get-Date -Format 'yyyy-MM-dd HH:mm'), (git -C $root rev-parse --short HEAD))
Set-Content "$stage\Setup and start Inhabit.cmd" -Encoding ascii -Value @'
@echo off
rem Double-click: checks this PC, installs what is missing, adds the Inhabit desktop icon and starts it.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1"
'@
Copy-Item "$root\package\READ ME FIRST.txt" $stage

$zip = Join-Path $out 'Inhabit-Setup.zip'
Remove-Item $zip -ErrorAction SilentlyContinue
& tar.exe -a -c -f $zip -C $out Inhabit  # Windows' own tar: handles zips over 2 GB, unlike Compress-Archive
if ($LASTEXITCODE) { throw "zip failed ($LASTEXITCODE)" }
'{0}  {1:N1} GB' -f $zip, ((Get-Item $zip).Length / 1GB)
