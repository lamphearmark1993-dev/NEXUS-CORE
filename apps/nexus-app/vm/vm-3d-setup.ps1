# NEXUS VM: free professional 3D / game dev tools (winget). Runs as SYSTEM via Run Command.
$ErrorActionPreference = "Continue"
$log = "C:\nexus-3d-setup.log"
function Log($m){ "$(Get-Date -Format s) $m" | Tee-Object -FilePath $log -Append }
$winget = (Get-ChildItem "C:\Program Files\WindowsApps\Microsoft.DesktopAppInstaller_*_x64__8wekyb3d8bbwe\winget.exe" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1).FullName
if (-not $winget) { $winget = "winget" }
$ids = @(
 "BlenderFoundation.Blender",      # modeling, sculpting, Cycles/Eevee rendering, animation
 "GodotEngine.GodotEngine",        # 2D/3D game engine
 "Unity.UnityHub",                 # Unity (Personal is free)
 "EpicGames.EpicGamesLauncher",    # Unreal Engine (free) - needs GPU to run well
 "FreeCAD.FreeCAD",                # parametric CAD
 "OpenSCAD.OpenSCAD",              # code-based CAD
 "CNR-ISTI-VCLab.MeshLab",         # mesh cleanup/processing
 "JannisX11.Blockbench",           # low-poly / Minecraft-style models
 "KDE.Krita",                      # textures / painting
 "GIMP.GIMP",                      # image editing
 "Inkscape.Inkscape",              # vector art
 "Audacity.Audacity",              # audio
 "Microsoft.VisualStudioCode",     # code editor
 "Git.Git",
 "Python.Python.3.12",
 "OpenJS.NodeJS.LTS"
)
foreach ($id in $ids) {
  Log "Installing $id"
  & $winget install --id $id -e --silent --accept-package-agreements --accept-source-agreements --scope machine 2>&1 | Out-File -Append $log
  if ($LASTEXITCODE -ne 0) { & $winget install --id $id -e --silent --accept-package-agreements --accept-source-agreements 2>&1 | Out-File -Append $log }
  Log "Done $id (exit $LASTEXITCODE)"
}
# Houdini Apprentice and Autodesk/Maxon education licenses need the user's own free account; not installed here.
Log "ALL DONE"
