<#
  NEXUS agent installer for the Windows VM. GENERATED from install-agent.template.ps1 by build_installer.py
  (agent.py is embedded below) - edit the template or agent.py, then run: python build_installer.py

  Works from `az vm run-command invoke` (runs as SYSTEM) or an elevated PowerShell:
    az vm run-command invoke -g nexus-core-rg -n nexus-vm --command-id RunPowerShellScript `
      --scripts "@install-agent.ps1" --parameters "Secret=<NEXUS_AGENT_SECRET>" "User=mark"

  What it does: installs Python 3.12 if missing, creates C:\nexus-agent with a venv and the agent,
  stores the secret (readable only by the user, SYSTEM and Administrators), makes a TLS certificate and
  prints its fingerprint, registers the "NEXUS Agent" scheduled task (At log on of $User, interactive,
  highest privileges), opens Windows Firewall TCP $Port, and keeps the display from sleeping/locking.
  All parameters are strings so run-command can pass them as Name=Value.
#>
param(
  [string]$Secret = "",
  [string]$User = "mark",
  [string]$InstallDir = "C:\nexus-agent",
  [string]$Port = "8765",
  [string]$AllowFrom = "Any",          # comma-separated IPs/CIDRs allowed by Windows Firewall (NSG is the main filter)
  [string]$Tls = "1",                  # "0" = plain HTTP (HMAC still required)
  [string]$UiTree = "1",               # "0" = skip pywinauto (GET /ui-tree then returns 501)
  [string]$AutoLogonPassword = ""      # optional: sign $User in at boot (Sysinternals Autologon, stored as an LSA secret)
)
# Native tools (pip, query, icacls) write to stderr; under PowerShell 5.1 "Stop" would turn that into failures.
# Cmdlets that must succeed use -ErrorAction Stop; native exit codes are checked.
$ErrorActionPreference = "Continue"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
function Say($m) { Write-Output "[nexus-agent] $m" }

if ($Secret.Length -lt 24 -or $Secret -match '\s') { throw "Pass -Secret (NEXUS_AGENT_SECRET): at least 24 characters, no spaces." }
$account = "$env:COMPUTERNAME\$User"

# 1. Python 3.12 (winget may have put it in the user's profile; otherwise install for all users)
$candidates = @("$env:ProgramFiles\Python312\python.exe", "C:\Users\$User\AppData\Local\Programs\Python\Python312\python.exe")
$py = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $py) {
  Say "Installing Python 3.12.10 for all users..."
  $exe = Join-Path $env:TEMP "python-3.12.10-amd64.exe"
  Invoke-WebRequest -ErrorAction Stop "https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe" -OutFile $exe -UseBasicParsing
  Start-Process $exe -ArgumentList "/quiet InstallAllUsers=1 PrependPath=1 Include_test=0 Include_launcher=1" -Wait
  $py = "$env:ProgramFiles\Python312\python.exe"
  if (-not (Test-Path $py)) { throw "Python install failed." }
}
Say "Python: $py"

# 2. Files
New-Item -ItemType Directory -Force -ErrorAction Stop -Path $InstallDir | Out-Null
$utf8 = New-Object System.Text.UTF8Encoding $false
$agentPy = @'
#__AGENT_PY__
'@
[IO.File]::WriteAllText((Join-Path $InstallDir "agent.py"), $agentPy, $utf8)
$reqs = @'
#__REQUIREMENTS__
'@
if ($UiTree -ne "0") { $reqs += "`npywinauto>=0.6.8`n" }
[IO.File]::WriteAllText((Join-Path $InstallDir "requirements.txt"), $reqs, $utf8)
[IO.File]::WriteAllText((Join-Path $InstallDir "secret.txt"), $Secret, $utf8)

# 3. venv + packages
$venvPy = Join-Path $InstallDir "venv\Scripts\python.exe"
if (-not (Test-Path $venvPy)) { & $py -m venv (Join-Path $InstallDir "venv"); if ($LASTEXITCODE) { throw "venv failed" } }
Say "Installing Python packages..."
& $venvPy -m pip install -q --disable-pip-version-check --upgrade pip 2>&1 | Out-Null
& $venvPy -m pip install -q --disable-pip-version-check -r (Join-Path $InstallDir "requirements.txt")
if ($LASTEXITCODE) { throw "pip install failed" }

# 4. Permissions: the user can run the agent and write its log; the secret and TLS key stay private
icacls $InstallDir /grant "${account}:(OI)(CI)M" /q | Out-Null
$env:NEXUS_AGENT_HOME = $InstallDir
$env:NEXUS_AGENT_PORT = $Port
$fp = ""
if ($Tls -ne "0") {
  $fp = & $venvPy (Join-Path $InstallDir "agent.py") --gen-cert 2>&1 | Where-Object { "$_" -like "NEXUS_AGENT_FINGERPRINT=*" } | Select-Object -First 1
  if (-not $fp) { throw "Could not create the TLS certificate (run again with Tls=0 to use plain HTTP)." }
} else {
  Remove-Item (Join-Path $InstallDir "cert.pem"), (Join-Path $InstallDir "key.pem") -ErrorAction SilentlyContinue
}
foreach ($f in @("secret.txt", "key.pem")) {
  $p = Join-Path $InstallDir $f
  if (Test-Path $p) { icacls $p /inheritance:r /grant:r "${account}:(R)" "*S-1-5-18:(F)" "*S-1-5-32-544:(F)" /q | Out-Null }
}

# 5. Scheduled task in the user's interactive session (services can't see the desktop)
$pyw = Join-Path $InstallDir "venv\Scripts\pythonw.exe"
$envArgs = "`"$(Join-Path $InstallDir 'agent.py')`""
if ($Tls -eq "0") { $envArgs += " --no-tls" }
$action = New-ScheduledTaskAction -Execute $pyw -Argument $envArgs -WorkingDirectory $InstallDir
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $account
$principal = New-ScheduledTaskPrincipal -UserId $account -LogonType Interactive -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 `
  -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable
Register-ScheduledTask -TaskName "NEXUS Agent" -Action $action -Trigger $trigger -Principal $principal -Settings $settings `
  -Description "NEXUS CORE desktop agent (port $Port)" -Force -ErrorAction Stop | Out-Null
[Environment]::SetEnvironmentVariable("NEXUS_AGENT_PORT", $Port, "Machine")
[Environment]::SetEnvironmentVariable("NEXUS_AGENT_HOME", $InstallDir, "Machine")
Say "Scheduled task 'NEXUS Agent' registered for $account (At log on)."

# 6. Firewall
Get-NetFirewallRule -DisplayName "NEXUS Agent*" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName "NEXUS Agent $Port" -Direction Inbound -Protocol TCP -LocalPort ([int]$Port) -Action Allow `
  -Profile Any -RemoteAddress ($AllowFrom -split "," | ForEach-Object { $_.Trim() }) -ErrorAction Stop | Out-Null
Say "Firewall: TCP $Port open from $AllowFrom."

# 7. Keep the screen usable: no display sleep, no idle lock
powercfg /change monitor-timeout-ac 0 | Out-Null
powercfg /change standby-timeout-ac 0 | Out-Null
New-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System" -Name InactivityTimeoutSecs -Value 0 -PropertyType DWord -Force | Out-Null

# 8. Helper: after closing Remote Desktop, move the session back to the console so the agent keeps a live screen
$helper = @'
@echo off
rem Run as administrator instead of just closing Remote Desktop: keeps the desktop unlocked for the NEXUS agent.
for /f "skip=1 tokens=3" %%s in ('query user %USERNAME%') do (%windir%\System32\tscon.exe %%s /dest:console)
'@
[IO.File]::WriteAllText((Join-Path $InstallDir "disconnect-keep-desktop.cmd"), $helper, (New-Object System.Text.ASCIIEncoding))
Copy-Item (Join-Path $InstallDir "disconnect-keep-desktop.cmd") "C:\Users\Public\Desktop\NEXUS - disconnect and keep desktop.cmd" -Force

# 9. Optional auto sign-in so the agent runs right after the VM starts
if ($AutoLogonPassword) {
  $zip = Join-Path $env:TEMP "AutoLogon.zip"
  Invoke-WebRequest -ErrorAction Stop "https://download.sysinternals.com/files/AutoLogon.zip" -OutFile $zip -UseBasicParsing
  Expand-Archive $zip -DestinationPath (Join-Path $env:TEMP "autologon") -Force
  & (Join-Path $env:TEMP "autologon\Autologon64.exe") $User $env:COMPUTERNAME $AutoLogonPassword /accepteula | Out-Null
  Say "Auto sign-in enabled for $User."
}

# 10. Start now if the user is signed in, then self-test
$signedIn = (query user 2>$null) -match "^\s*>?$User\s"
if ($signedIn) { Stop-ScheduledTask -TaskName "NEXUS Agent"; Start-ScheduledTask -TaskName "NEXUS Agent"; Start-Sleep -Seconds 6 }
& $venvPy (Join-Path $InstallDir "agent.py") --selftest
if (-not $signedIn) { Say "$User is not signed in; the agent starts at their next sign-in (RDP or auto sign-in)." }
$scheme = if ($Tls -ne "0") { "https" } else { "http" }
Say "Done. NEXUS_AGENT_URL=${scheme}://<VM public IP>:$Port"
if ($fp) { Say $fp }
