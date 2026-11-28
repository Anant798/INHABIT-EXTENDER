# Joins the turntable frames from blender/render_turntables.py into one strip per fixture and finish:
# tablet/assets/spin-<item>-<model>-<finish>.jpg, 24 frames of 320 x 320 side by side on the studio background.
#   powershell -ExecutionPolicy Bypass -File tools\make-spins.ps1
$ErrorActionPreference = 'Stop'
$src = Join-Path $env:TEMP 'inhabit-spins'
$out = Join-Path $PSScriptRoot '..\tablet\assets'
$sets = Get-ChildItem $src -Filter '*-00.png' | ForEach-Object { $_.Name -replace '-00\.png$', '' }
foreach ($s in $sets) {
    $dest = Join-Path $out "spin-$s.jpg"
    ffmpeg -y -loglevel error -framerate 1 -i (Join-Path $src "$s-%02d.png") `
        -filter_complex 'color=c=0xF3EFE8:s=320x320[bg];[bg][0:v]overlay=shortest=1,tile=24x1' -frames:v 1 -q:v 4 $dest
}
"$($sets.Count) spin strips in $out"
