# Inhabit setup, for the client's PC. Run by "Setup and start Inhabit.cmd" from the unzipped folder.
# 1. Checks the PC can run it (Windows, graphics card, memory, disk), and says plainly if not.
# 2. Installs only what is missing: the Microsoft runtime libraries the 3D engine needs.
# 3. Copies Inhabit to this user's apps folder (no admin rights needed for that), adds a desktop icon, starts it.
# Running it again updates the installed copy.
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$src = Join-Path $here 'app'
$dest = Join-Path $env:LOCALAPPDATA 'Inhabit'
function Say($t, $c = 'Gray') { Write-Host $t -ForegroundColor $c }
function Fail($t) { Say ''; Say $t 'Red'; Say ''; Read-Host 'Press Enter to close'; exit 1 }
function Ask($t) { (Read-Host "$t [y/N]") -match '^[yY]' }

Say ''
Say '  inhabit  -  setup' 'White'
Say '  -----------------' 'DarkGray'
if (-not (Test-Path (Join-Path $src 'start-inhabit.ps1'))) { Fail 'The app folder is missing. Unzip the whole download first, then run this again.' }

# ---- 1. Can this PC run it? ----------------------------------------------------------------------
$os = Get-CimInstance Win32_OperatingSystem
if (-not [Environment]::Is64BitOperatingSystem -or [int]$os.BuildNumber -lt 19041) {
    Fail "Inhabit needs 64-bit Windows 10 (version 2004 or later) or Windows 11. This PC has $($os.Caption), build $($os.BuildNumber)."
}
Say "  Windows        $($os.Caption)  OK" 'Green'

$gpus = Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name
$rtx = $gpus | Where-Object { $_ -match 'NVIDIA.*RTX' } | Select-Object -First 1
if ($rtx) {
    $vram = $null
    $smi = Get-Command nvidia-smi -ErrorAction SilentlyContinue
    if ($smi) { $vram = [int]((& nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits | Select-Object -First 1).Trim()) }
    $note = if ($vram) { "  ($([math]::Round($vram / 1024)) GB)" } else { '' }
    Say "  Graphics card  $rtx$note  OK" 'Green'
    if ($vram -and $vram -lt 7500) { Say '  Note: under 8 GB of graphics memory; the room may run slowly.' 'Yellow' }
} else {
    Say "  Graphics card  $($gpus -join ', ')" 'Yellow'
    Say '  Inhabit needs an NVIDIA RTX graphics card (RTX 4060 or better) for its lighting and reflections.' 'Yellow'
    if (-not (Ask '  Install anyway?')) { exit 1 }
}

$ramGB = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)
if ($ramGB -lt 15) { Say "  Memory         $ramGB GB: 16 GB or more is recommended; it may run slowly." 'Yellow' }
else { Say "  Memory         $ramGB GB  OK" 'Green' }

$needGB = [math]::Ceiling(((Get-ChildItem $src -Recurse -File | Measure-Object Length -Sum).Sum / 1GB) + 1)
$drive = Get-PSDrive ($env:LOCALAPPDATA.Substring(0, 1))
$freeGB = [math]::Floor($drive.Free / 1GB)
if ($freeGB -lt $needGB) { Fail "Inhabit needs about $needGB GB free on drive $($drive.Name):, and there is $freeGB GB. Free some space and run this again." }
Say "  Disk space     $freeGB GB free, needs $needGB GB  OK" 'Green'

$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
if (-not (Test-Path $edge)) { Fail 'Microsoft Edge is missing (it comes with Windows). Install Edge from microsoft.com/edge, then run this again.' }
Say '  Microsoft Edge OK' 'Green'

# ---- 2. What's missing: the Visual C++ runtime (and DirectX parts) the 3D engine needs --------------
$vc = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64' -ErrorAction SilentlyContinue
if ($vc -and $vc.Installed -eq 1 -and [int]$vc.Major -ge 14 -and [int]$vc.Minor -ge 40) {
    Say '  Runtime        Visual C++ already installed  OK' 'Green'
} else {
    $prereq = Get-ChildItem (Join-Path $src 'unreal') -Recurse -Filter 'UEPrereqSetup_x64.exe' | Select-Object -First 1
    if (-not $prereq) { Fail 'The runtime installer is missing from the download. Unzip the whole download again.' }
    Say '  Runtime        installing Microsoft Visual C++ (Windows will ask for permission)...' 'Yellow'
    $p = Start-Process $prereq.FullName -ArgumentList '/quiet', '/norestart' -Verb RunAs -Wait -PassThru
    if ($p.ExitCode -notin 0, 3010) { Fail "The runtime install did not finish (code $($p.ExitCode)). Run this again, and allow it when Windows asks." }
    Say '  Runtime        installed  OK' 'Green'
}

# ---- 3. Install, icon, start ------------------------------------------------------------------------
# An earlier Inhabit here: close it and remove it whole (program, shortcuts), then install this one fresh.
# Kept: logs and the room display's browser settings (its camera permission), which are not part of the program.
$old = Join-Path $dest 'app'
$newVersion = (Get-Content (Join-Path $src 'version.txt') -ErrorAction SilentlyContinue | Select-Object -First 1)
if (Test-Path $old) {
    $oldVersion = (Get-Content (Join-Path $old 'version.txt') -ErrorAction SilentlyContinue | Select-Object -First 1)
    if (-not $oldVersion) { $oldVersion = 'an earlier version' }
    Say "  Found Inhabit  $oldVersion : removing it" 'Yellow'
    $running = Join-Path $old 'stop-inhabit.ps1'
    if (Test-Path $running) { & powershell -NoProfile -ExecutionPolicy Bypass -File $running -Quiet }
    Get-Process 'Inhabit*' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    for ($i = 0; $i -lt 10 -and (Test-Path $old); $i++) {  # files can stay locked a moment after the programs close
        Remove-Item $old -Recurse -Force -ErrorAction SilentlyContinue
        if (Test-Path $old) { Start-Sleep 1 }
    }
    if (Test-Path $old) { Fail "The old Inhabit at $old could not be removed (a file is still in use). Restart the PC and run this again." }
    foreach ($dir in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
        Remove-Item (Join-Path $dir 'Inhabit.lnk') -ErrorAction SilentlyContinue
    }
    Say '  Old version    removed  OK' 'Green'
}
Say "  Installing     $newVersion to $dest ..."
New-Item -ItemType Directory -Force $dest | Out-Null
robocopy $src (Join-Path $dest 'app') /MIR /NFL /NDL /NJH /NJS /NP /R:2 /W:1 | Out-Null
if ($LASTEXITCODE -ge 8) { Fail "Copying the files failed (robocopy code $LASTEXITCODE)." }

$ws = New-Object -ComObject WScript.Shell
foreach ($dir in @([Environment]::GetFolderPath('Desktop'), (Join-Path ([Environment]::GetFolderPath('Programs')) ''))) {
    $lnk = $ws.CreateShortcut((Join-Path $dir 'Inhabit.lnk'))
    $lnk.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
    $lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$dest\app\start-inhabit.ps1`""
    $lnk.WorkingDirectory = "$dest\app"
    $lnk.IconLocation = "$dest\app\inhabit.ico"
    $lnk.Description = 'Inhabit - interactive bathroom showroom'
    $lnk.Save()
}
Say '  Desktop icon   Inhabit  OK' 'Green'
Say ''
Say '  Starting Inhabit...' 'White'
Start-Process "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$dest\app\start-inhabit.ps1`"" -WorkingDirectory "$dest\app"
Start-Sleep 2
