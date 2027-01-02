# nexus-agent (Windows VM side)

- `agent.py`: the agent (Python standard-library HTTP server + mss/Pillow/pyautogui, optional pywinauto). `NEXUS_AGENT_BACKEND=fake` runs it without a desktop for tests.
- `install-agent.ps1`: self-contained installer for `az vm run-command invoke` (agent.py is embedded). **Generated**: edit
  `install-agent.template.ps1` or `agent.py`, then run `python build_installer.py`.
- `requirements.txt`: Python packages (pywinauto is added by the installer unless `UiTree=0`).

Setup, NSG rule and settings: `docs/AGENT.md`.
