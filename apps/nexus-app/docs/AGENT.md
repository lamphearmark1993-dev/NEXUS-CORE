# NEXUS Agent: let NEXUS use the Windows PC

The **Agent** tab shows the PC's screen live on your phone. Type (or say) what you want done. NEXUS takes a screenshot, asks the
selected model what to do, clicks or types, and repeats until the job is done (25 steps by default, then it pauses; say
"continue" to keep going). **Manual** mode turns the screen into a touchpad: tap = click, double tap = double-click,
hold = right-click, plus Enter/Esc/Tab/Win/scroll keys, and the text box types on the PC.
**■ Stop** halts a run at once. **History** replays every run step by step (screenshot + action).

```
phone ──HTTPS──> NEXUS web app ──HMAC-signed HTTPS (pinned cert)──> nexus-agent on the VM :8765 ──> desktop (mss / pyautogui / pywinauto)
                      └──> model (Azure OpenAI / Gemini / GitHub Models / DeepSeek …)
```

## 1. Install the agent on the VM

The PC must be running. The script installs Python 3.12 if it's missing, the agent, its packages, a TLS certificate,
a **"NEXUS Agent" scheduled task (At log on, user mark, interactive)**, and a Windows Firewall rule for TCP 8765.

```bash
SECRET=$(openssl rand -hex 32)      # keep it: it goes in the web app's NEXUS_AGENT_SECRET
az vm run-command invoke -g nexus-core-rg -n nexus-vm --command-id RunPowerShellScript \
  --scripts @apps/nexus-app/vm/nexus-agent/install-agent.ps1 \
  --parameters "Secret=$SECRET" "User=mark"
```
The output ends with `NEXUS_AGENT_FINGERPRINT=<64 hex>`. Copy it into the web app settings.
Optional parameters: `Port=8765`, `AllowFrom=<ip,ip>` (Windows Firewall filter), `Tls=0` (plain HTTP, still HMAC-signed),
`UiTree=0` (skip pywinauto), `AutoLogonPassword=<mark's password>` (signs mark in at boot, so the agent runs without an RDP sign-in first).

The agent runs only while **mark is signed in to the desktop**, because a Windows service can't see the screen.
- After the VM starts, either sign in once with Remote Desktop or use `AutoLogonPassword`.
- Closing Remote Desktop locks the session and the screen goes black for the agent. Instead, run
  **"NEXUS - disconnect and keep desktop"** on the PC's desktop (as administrator). It hands the session back to the console, still unlocked.
- The installer turns off display sleep and the idle lock.

## 2. Open port 8765 only to the web app (NSG)

```bash
IPS=$(az webapp show -g nexus-core-rg -n nexus-core-mark --query possibleOutboundIpAddresses -o tsv | tr ',' ' ')
NSG=$(az network nic show --ids $(az vm show -g nexus-core-rg -n nexus-vm --query 'networkProfile.networkInterfaces[0].id' -o tsv) \
      --query 'networkSecurityGroup.id' -o tsv | xargs basename)
az network nsg rule create -g nexus-core-rg --nsg-name "$NSG" -n Allow-NEXUS-Agent-8765 --priority 310 \
  --direction Inbound --access Allow --protocol Tcp --destination-port-ranges 8765 \
  --source-address-prefixes $IPS --description "NEXUS web app -> nexus-agent"
```
Use `possibleOutboundIpAddresses` (the full set the app can ever use), not `outboundIpAddresses`. Re-run this after changing the App Service plan.
If the NSG sits on the subnet instead of the NIC, get it from `az network vnet subnet show`.

## 3. Web app settings

| Setting | Value |
|---|---|
| `NEXUS_AGENT_URL` | `https://74.152.70.47:8765` (or `http://…` with `Tls=0`) |
| `NEXUS_AGENT_SECRET` | the `$SECRET` above (24+ chars) |
| `NEXUS_AGENT_FINGERPRINT` | from the installer output. With it, NEXUS accepts only that self-signed certificate |
| `AGENT_MAX_STEPS` | steps per run before pausing (default 25, hard cap `AGENT_STEPS_LIMIT` 100) |
| `AGENT_MAX_MINUTES` | time per run before pausing (default 10) |
| `AGENT_FALLBACK_MODEL` | model id used when the picked model errors or can't see the screen (default `gemini`, set `""` to disable) |
| `AGENT_IMAGE_WIDTH` | screenshot width sent to the model (default 1280) |
| `AGENT_KEEP_SESSIONS` | runs kept for replay (default 20; screenshots in `DATA_DIR/agent/`) |

## 4. Models (picker in Chat and Agent; the first one configured is the default)

| Provider | Settings | Notes |
|---|---|---|
| Azure OpenAI | `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_DEPLOYMENT` (gpt-41-mini) | default; vision |
| Google Gemini | `GEMINI_API_KEY` (+ optional `GEMINI_MODEL`) | vision; picks the newest stable `gemini-N-flash` from `/models` if `GEMINI_MODEL` isn't set; Agent fallback |
| GitHub Models | `GITHUB_MODELS_TOKEN` (+ `GITHUB_MODELS_MODEL`, default `openai/gpt-4.1`; `GITHUB_MODELS_DISCOVER`, default `deepseek`) | DeepSeek models are found in the catalog at startup, and image support comes from the catalog. **GitHub announced GitHub Models' retirement on 2026-07-30**; if the catalog doesn't answer, only `GITHUB_MODELS_MODEL` is listed and calls fail, and the Agent falls back to Gemini |
| DeepSeek API | `DEEPSEEK_API_KEY` (+ `DEEPSEEK_MODEL`, default `deepseek-chat`) | api.deepseek.com, paid, text-only |
| Azure DeepSeek | `AZURE_DEEPSEEK_ENDPOINT`, `AZURE_DEEPSEEK_KEY`, `AZURE_DEEPSEEK_DEPLOYMENT` | optional; endpoint may be `https://<res>.services.ai.azure.com/models`, `…/openai/v1`, `…/openai/deployments/<name>`, or the resource root |
| Anything OpenAI-compatible | `NEXUS_MODELS` JSON (see `src/server.js`) | `"vision": false` for text-only |

Text-only models (DeepSeek) get the accessibility tree from `GET /ui-tree` (window titles and named controls with their centre
coordinates) instead of the image. Models without tool-calling (DeepSeek-R1) answer with a JSON action in text.

## Agent HTTP API (on the VM; every call signed)
`Authorization: Bearer v1.<unix-ts>.<nonce>.<hex HMAC-SHA256(secret, "v1\n<ts>\n<nonce>\n<METHOD>\n<path?query>\n<sha256-hex(body)>")>`:
valid for 5 minutes, and each nonce works once.

| | |
|---|---|
| `GET /health` | `{ok, version, screen:{w,h}, ui_tree}` |
| `GET /screenshot?w=1280&q=60&cursor=1` | JPEG; headers `X-Screen-Width/Height`, `X-Image-Width/Height` |
| `POST /action` | `{type: click|double_click|right_click|move|drag|type|key|hotkey|scroll|wait, x, y, x2, y2, text, key, keys[], amount, seconds, button, space:"norm"?}` (pixels, or 0–1 with `space:"norm"`) |
| `GET /ui-tree` | foreground window, open windows, up to 250 visible named elements |

Logs: `C:\nexus-agent\agent.log`. To update the agent, re-run the same install command. Tests: `npm test` (see `tests/agent/`).
