"""Headless-Chromium UI test of the Agent tab against the local mock stack (stack.mjs).
Run: python3 tests/agent/ui_e2e.py   (needs playwright + chromium). Prints a JSON summary, exits 1 on failure."""
import asyncio, json, os, subprocess, sys, time, hmac, hashlib, secrets, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
KEY = "local-test-key-123"
SECRET = "test-agent-secret-0123456789abcdef"
results = []
NOPROXY = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # loopback only; ignore HTTP(S)_PROXY

def check(name, ok, detail=""):
    results.append({"test": name, "ok": bool(ok), "detail": str(detail)[:300]})

def start_stack(*args):
    p = subprocess.Popen(["node", os.path.join(HERE, "stack.mjs"), *args], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
    return p, json.loads(p.stdout.readline())

def agent_actions(url):
    ts, nonce = str(int(time.time())), secrets.token_hex(12)
    msg = "\n".join(["v1", ts, nonce, "GET", "/_test/actions", hashlib.sha256(b"").hexdigest()])
    sig = hmac.new(SECRET.encode(), msg.encode(), hashlib.sha256).hexdigest()
    req = urllib.request.Request(url + "/_test/actions", headers={"Authorization": f"Bearer v1.{ts}.{nonce}.{sig}"})
    with NOPROXY.open(req) as r:
        return json.load(r)["actions"]

FAKE_SPEECH = """
window.__speech = [];
class FakeSR { constructor() { this.lang = 'en-US'; }
  start() { const text = window.__speech.shift() || ''; setTimeout(() => { this.onresult && this.onresult({ results: [[{ transcript: text }]] }); this.onend && this.onend(); }, 50); }
  stop() { this.onend && this.onend(); } }
window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
"""

async def wait_js(pg, fn, timeout=8000):
    """wait_for_function needs eval, which the app's CSP blocks; poll with evaluate instead."""
    end = time.time() + timeout / 1000
    while time.time() < end:
        if await pg.evaluate(fn):
            return
        await pg.wait_for_timeout(100)
    raise TimeoutError("timed out: " + fn[:80])

async def login(pg, base):
    await pg.goto(base, wait_until="networkidle")
    await pg.fill("#key", KEY); await pg.click("#login button")
    await pg.wait_for_selector("#chat:not(.hidden)", timeout=5000)

async def main():
    from playwright.async_api import async_playwright
    errors, shots = [], []
    proc, st = start_stack()
    base = st["base"]
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            ctx = await b.new_context(viewport={"width": 412, "height": 900}, has_touch=True)
            await ctx.add_init_script(FAKE_SPEECH)
            pg = await ctx.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("request", lambda r: "/api/agent/screenshot" in r.url and shots.append(time.time()))
            await login(pg, base)
            check("nav has Agent tab", await pg.is_visible("nav button[data-tab=agent]"))
            chat_opts = await pg.eval_on_selector_all("#modelPick option", "els => els.map(e => e.textContent)")
            agent_opts = await pg.eval_on_selector_all("#agentModel option", "els => els.map(e => e.value)")
            check("model picker in Chat and Agent lists all providers, Azure first", len(agent_opts) == 6 and len(chat_opts) == 6 and agent_opts[0] == "default"
                  and await pg.input_value("#agentModel") == "default" and "github:deepseek/DeepSeek-V3-0324" in agent_opts and "gemini" in agent_opts, f"{chat_opts} / {agent_opts}")

            await pg.click("nav button[data-tab=agent]")
            await wait_js(pg, "() => document.querySelector('#agentScreen').naturalWidth > 0", 8000)
            nat = await pg.evaluate("[document.querySelector('#agentScreen').naturalWidth, document.querySelector('#agentScreen').naturalHeight]")
            check("Agent tab renders the live screen", nat[0] > 0, f"image {nat}")
            n0 = len(shots); await pg.wait_for_timeout(3000); fps = (len(shots) - n0) / 3
            check("live screen polls ~1-2 fps", 0.7 <= fps <= 2.5, f"{fps:.2f} fps")
            check("label shows Live", "Live" in (await pg.text_content("#screenLabel")), await pg.text_content("#screenLabel"))

            before = len(agent_actions(st["agent"]))
            await pg.fill("#agentInput", "open notepad"); await pg.press("#agentInput", "Enter")
            await pg.wait_for_selector("#agentLog .step.end", timeout=10000)
            log = await pg.eval_on_selector_all("#agentLog .step", "els => els.map(e => e.textContent)")
            acts = agent_actions(st["agent"])[before:]
            check("Enter runs: log shows steps and result", log[0] == "open notepad" and any("key" in l and "win" in l for l in log) and "Notepad is open" in log[-1], log)
            check("run executed actions on the PC", [a["type"] for a in acts] == ["key", "type", "key"], acts)

            # voice "continue" resumes the same session (long task paused at max steps first)
            await pg.click("#agentNew")
            await pg.evaluate("() => fetch('/api/agent/run', {method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer '+localStorage.getItem('nexus_token')}, body: JSON.stringify({instruction:'long job', max_steps:2})}).then(r => r.text())")
            sess = await pg.evaluate("() => fetch('/api/agent/sessions', {headers:{Authorization:'Bearer '+localStorage.getItem('nexus_token')}}).then(r => r.json())")
            await pg.evaluate("window.__speech.push('continue')")
            await pg.click("#agentMic")
            await wait_js(pg, "() => [...document.querySelectorAll('#agentLog .step.end')].some(e => e.textContent.includes('Finished after continuing'))", 10000)
            sess2 = await pg.evaluate("() => fetch('/api/agent/sessions', {headers:{Authorization:'Bearer '+localStorage.getItem('nexus_token')}}).then(r => r.json())")
            check("saying \"continue\" resumes the paused session", sess2[0]["id"] == sess[0]["id"] and sess2[0]["status"] == "done", f"{sess[0]['id']} -> {sess2[0]['id']} {sess2[0]['status']}")

            # Stop
            await pg.click("#agentNew")
            await pg.fill("#agentInput", "slow work"); await pg.press("#agentInput", "Enter")
            await pg.wait_for_selector("#agentLog .step[data-n]", timeout=10000)
            await pg.click("#agentStop")
            await pg.wait_for_selector("#agentLog .step.bad:has-text('Stopped')", timeout=5000)
            check("Stop button halts the run", True)

            # Manual mode: tap = click at that spot
            await pg.click("#agentMode")
            check("manual mode shows key bar", await pg.is_visible("#manualKeys"))
            before = len(agent_actions(st["agent"]))
            box = await pg.locator("#agentScreen").bounding_box()
            await pg.mouse.click(box["x"] + box["width"] * 0.25, box["y"] + box["height"] * 0.5)
            await pg.wait_for_timeout(500)
            await pg.click("#manualKeys [data-key=enter]"); await pg.wait_for_timeout(300)
            await pg.fill("#agentInput", "hello"); await pg.press("#agentInput", "Enter"); await pg.wait_for_timeout(400)
            acts = agent_actions(st["agent"])[before:]
            c = acts[0] if acts else {}
            check("tap-to-click sends a click at the tapped spot", c.get("type") == "click" and abs(c["x"] - 480) <= 4 and abs(c["y"] - 540) <= 4, acts)
            check("manual keys and typing reach the PC", [a["type"] for a in acts[1:]] == ["key", "type"] and acts[2].get("text") == "hello", acts[1:])
            await pg.click("#agentMode")

            # History + replay
            await pg.click("#agentHistBtn")
            await pg.wait_for_selector("#agentHistory .hist")
            n_hist = await pg.locator("#agentHistory .hist").count()
            await pg.locator("#agentHistory [data-open]").last.click()   # oldest = open notepad
            await pg.wait_for_selector("#replayBar:not(.hidden)")
            lbl1 = await pg.text_content("#screenLabel")
            await pg.click("#replayNext"); await pg.wait_for_timeout(400)
            lbl2 = await pg.text_content("#screenLabel")
            check("history lists runs and replay shows screenshots + actions", n_hist >= 3 and lbl1.startswith("Replay · step 1") and "step 2" in lbl2, f"{n_hist} runs; {lbl1} | {lbl2}")
            await pg.click("#replayLive")
            check("back to live hides replay", await pg.is_hidden("#replayBar"))

            # Other tabs still work
            await pg.click("nav button[data-tab=projects]"); await pg.wait_for_selector("#projects .card")
            check("Projects tab still works", await pg.locator("#projects .card").count() == 5)
            await pg.click("nav button[data-tab=chat]")
            await pg.fill("#chatInput", "hello"); await pg.click("#chatForm button:not([type=button])"); await pg.wait_for_timeout(800)
            last = await pg.eval_on_selector_all("#messages .msg", "els => els.slice(-1).map(e => e.textContent)")
            check("Chat tab still works with the picker", last and last[0].startswith("Chat reply"), last)
            sw = await pg.evaluate("async () => (await caches.keys())")
            check("service worker cache v7", "nexus-v7" in sw, sw)
            await b.close()
    finally:
        proc.stdin.close(); proc.wait(5)

    # VM off -> Start button (mock Azure Resource Manager)
    proc, st = start_stack("--vm")
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            pg = await (await b.new_context(viewport={"width": 412, "height": 900})).new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            await login(pg, st["base"])
            await pg.click("nav button[data-tab=agent]")
            await pg.wait_for_selector("#agentVm:not(.hidden) #agentVmStart", timeout=8000)
            await pg.click("#agentVmStart")
            await wait_js(pg, "() => document.querySelector('#agentVmMsg').textContent.includes('Start requested')", 5000)
            arm = json.load(NOPROXY.open(st["mock"] + "/_log"))
            check("VM off shows Start PC, which starts the VM", any(x.get("arm") and x["method"] == "POST" and "/start" in x["path"] for x in arm))
            await b.close()
    finally:
        proc.stdin.close(); proc.wait(5)
    check("no page errors", not errors, errors)
    print(json.dumps(results, indent=1))
    failed = [r for r in results if not r["ok"]]
    print(f"UI: {len(results) - len(failed)}/{len(results)} passed")
    sys.exit(1 if failed else 0)

asyncio.run(main())
