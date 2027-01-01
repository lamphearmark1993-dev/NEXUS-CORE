$ErrorActionPreference = "Continue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$tools = "C:\GameDev"; New-Item -ItemType Directory -Force -Path $tools | Out-Null
$log = "$tools\setup-log.txt"
function Log($m) { "$(Get-Date -Format s) $m" | Tee-Object -FilePath $log -Append }

# Chocolatey
if (-not (Get-Command choco -ErrorAction SilentlyContinue)) {
  Set-ExecutionPolicy Bypass -Scope Process -Force
  iex ((New-Object Net.WebClient).DownloadString('https://community.chocolatey.org/install.ps1'))
  $env:Path += ";C:\ProgramData\chocolatey\bin"
}
foreach ($p in @("godot", "vscode", "git", "python", "tiled", "7zip", "blender", "krita", "inkscape", "gimp", "audacity", "lmms", "love", "blockbench", "magicavoxel", "nodejs-lts")) {
  Log "choco install $p"; choco install $p -y --no-progress | Out-Null
}

function Get-Release($repo, $pattern) {
  $r = Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest" -Headers @{ "User-Agent" = "setup" }
  $a = $r.assets | Where-Object { $_.name -match $pattern } | Select-Object -First 1
  if (-not $a) { Log "No asset for $repo ($pattern)"; return $null }
  $out = Join-Path $tools $a.name
  Log "Downloading $($a.name)"; Invoke-WebRequest $a.browser_download_url -OutFile $out -UseBasicParsing
  return $out
}
function Unzip($zip, $name) { if ($zip) { & "C:\Program Files\7-Zip\7z.exe" x $zip "-o$tools\$name" -y | Out-Null; Remove-Item $zip } }

# GB Studio (Game Boy games, no coding needed)
$f = Get-Release "chrismaltby/gb-studio" "[Ww]indows.*64.*\.zip$|win.*x64.*\.zip$"; Unzip $f "GB Studio"
# Pixelorama (pixel art / sprites)
$f = Get-Release "Orama-Interactive/Pixelorama" "Windows.*64.*\.zip$"; Unzip $f "Pixelorama"
# Mesen (NES/SNES/Game Boy/GBA/PC Engine/SMS emulator for testing your games)
$f = Get-Release "SourMesen/Mesen2" "Windows.*\.zip$"; Unzip $f "Mesen"
# SGDK (Sega Genesis / Mega Drive dev kit)
$f = Get-Release "Stephane-D/SGDK" "\.7z$|\.zip$"; Unzip $f "SGDK"

# Defold (2D/3D engine)
$f = Get-Release "defold/defold" "x86_64-win32.*\.zip$|Defold-x86_64-win32\.zip$"; Unzip $f "Defold"
# TIC-80 (fantasy console for tiny retro games)
$f = Get-Release "nesbox/TIC-80" "win.*\.zip$|windows.*\.zip$"; Unzip $f "TIC-80"
# raylib (C/C++ game library, 2D + 3D)
$f = Get-Release "raysan5/raylib" "win64_mingw.*\.zip$"; Unzip $f "raylib"

# Desktop shortcuts for all users
$ws = New-Object -ComObject WScript.Shell
Get-ChildItem $tools -Recurse -Include "GB Studio.exe","Pixelorama.exe","Mesen.exe","Defold.exe","tic80.exe" | ForEach-Object {
  $s = $ws.CreateShortcut("C:\Users\Public\Desktop\$($_.BaseName).lnk"); $s.TargetPath = $_.FullName; $s.Save()
}
Log "Done. Tools in $tools"
Get-Content $log
