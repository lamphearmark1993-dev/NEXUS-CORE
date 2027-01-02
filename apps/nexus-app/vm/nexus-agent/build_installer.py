"""Embed agent.py and requirements.txt into install-agent.ps1 (run after editing either)."""
import pathlib

here = pathlib.Path(__file__).parent
agent = (here / "agent.py").read_text(encoding="utf-8").rstrip("\n")
reqs = (here / "requirements.txt").read_text(encoding="utf-8").rstrip("\n")
assert not any(line.startswith("'@") for line in agent.splitlines()), "agent.py must not contain a line starting with '@"
assert (agent + reqs).isascii(), "keep agent.py and requirements.txt ASCII (PowerShell 5.1 reads BOM-less scripts as ANSI)"
tpl = (here / "install-agent.template.ps1").read_text(encoding="utf-8")
out = tpl.replace("#__AGENT_PY__", agent).replace("#__REQUIREMENTS__", reqs)
(here / "install-agent.ps1").write_text(out.replace("\r\n", "\n").replace("\n", "\r\n"), encoding="utf-8")
print(f"install-agent.ps1 written ({len(out)} chars)")
