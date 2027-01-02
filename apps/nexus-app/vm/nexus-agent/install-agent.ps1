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
"""NEXUS agent: lets NEXUS CORE see and drive this Windows desktop.

Runs inside the signed-in user's desktop session (a scheduled task "At log on"),
because a Windows service cannot see or touch the interactive desktop.

Endpoints (every call needs a valid HMAC bearer, see `check_auth`):
  GET  /health                         -> {"ok": true, "screen": {...}, ...}
  GET  /screenshot?w=1280&q=60&cursor=1 -> JPEG (headers X-Screen-Width/Height, X-Image-Width/Height)
  POST /action {"type": ..., ...}       -> {"ok": true, ...}
  GET  /ui-tree                         -> accessibility summary of the foreground window (pywinauto)

Auth header:  Authorization: Bearer v1.<unix-ts>.<nonce>.<hex-sig>
  sig = HMAC-SHA256(secret, "v1\n<ts>\n<nonce>\n<METHOD>\n<path?query>\n<sha256-hex(body)>")
  ts must be within 5 minutes; each nonce is accepted once.

Standard library HTTP server (no web framework to install); mss + Pillow + pyautogui do the work,
pywinauto is optional (only /ui-tree needs it). NEXUS_AGENT_BACKEND=fake swaps in a test backend.
"""
import argparse
import hashlib
import hmac
import io
import json
import logging
import logging.handlers
import os
import ssl
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

VERSION = "1.0.0"
HOME = os.environ.get("NEXUS_AGENT_HOME") or os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("NEXUS_AGENT_PORT", "8765"))
BIND = os.environ.get("NEXUS_AGENT_BIND", "0.0.0.0")
SKEW = 300          # seconds a signed request stays valid
MAX_BODY = 1_000_000

log = logging.getLogger("nexus-agent")


def load_secret():
    s = os.environ.get("NEXUS_AGENT_SECRET", "").strip()
    if not s:
        try:
            with open(os.path.join(HOME, "secret.txt"), encoding="utf-8") as f:
                s = f.read().strip()
        except OSError:
            pass
    return s


# ---------------------------------------------------------------- auth
class Auth:
    def __init__(self, secret):
        self.key = secret.encode()
        self.seen = {}
        self.lock = threading.Lock()

    def check(self, header, method, target, body):
        if not header.startswith("Bearer v1."):
            return False
        parts = header[len("Bearer "):].split(".")
        if len(parts) != 4:
            return False
        _, ts, nonce, sig = parts
        try:
            ts_i = int(ts)
        except ValueError:
            return False
        now = time.time()
        if abs(now - ts_i) > SKEW or not (8 <= len(nonce) <= 64):
            return False
        msg = "\n".join(["v1", ts, nonce, method.upper(), target, hashlib.sha256(body).hexdigest()])
        expected = hmac.new(self.key, msg.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, sig):
            return False
        with self.lock:
            if nonce in self.seen:
                return False
            if len(self.seen) > 20000:
                self.seen = {k: v for k, v in self.seen.items() if now - v < 2 * SKEW}
            self.seen[nonce] = now
        return True


# ---------------------------------------------------------------- backends
KEY_ALIASES = {"return": "enter", "escape": "esc", "windows": "win", "super": "win", "meta": "win", "cmd": "win",
               "control": "ctrl", "del": "delete", "pgup": "pageup", "pgdn": "pagedown", "arrowup": "up",
               "arrowdown": "down", "arrowleft": "left", "arrowright": "right", "spacebar": "space", "bksp": "backspace"}


def norm_key(k):
    k = str(k).strip().lower()
    return KEY_ALIASES.get(k, k)


def split_keys(keys):
    if isinstance(keys, str):
        keys = keys.replace("-", "+").split("+")
    return [norm_key(k) for k in keys if str(k).strip()][:5]


class WindowsBackend:
    """Real desktop: mss for capture, pyautogui for input, pywinauto for the UI tree."""

    def __init__(self):
        import ctypes
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(2)   # physical pixels for capture and input alike
        except Exception:
            try:
                ctypes.windll.user32.SetProcessDPIAware()
            except Exception:
                pass
        import pyautogui
        pyautogui.FAILSAFE = False   # corner fail-safe would fight the agent; NEXUS has STOP instead
        pyautogui.PAUSE = 0.05
        self.pg = pyautogui
        self.input_lock = threading.Lock()

    def screen(self):
        import mss
        with mss.mss() as s:
            m = s.monitors[1]
            return {"left": m["left"], "top": m["top"], "w": m["width"], "h": m["height"]}

    def grab(self):
        import mss
        from PIL import Image
        with mss.mss() as s:
            m = s.monitors[1]
            raw = s.grab(m)
            img = Image.frombytes("RGB", raw.size, raw.bgra, "raw", "BGRX")
        return img, {"left": m["left"], "top": m["top"], "w": m["width"], "h": m["height"]}

    def cursor(self):
        p = self.pg.position()
        return p[0], p[1]

    def do(self, a, scr):
        pg = self.pg
        t = a["type"]
        with self.input_lock:
            if t in ("click", "double_click", "right_click"):
                button = "right" if t == "right_click" else a.get("button", "left")
                clicks = 2 if t == "double_click" else 1
                pg.click(a["x"], a["y"], clicks=clicks, interval=0.08, button=button)
            elif t == "move":
                pg.moveTo(a["x"], a["y"], duration=0.1)
            elif t == "drag":
                pg.moveTo(a["x"], a["y"])
                pg.mouseDown(button=a.get("button", "left"))
                pg.moveTo(a["x2"], a["y2"], duration=0.4)
                pg.mouseUp(button=a.get("button", "left"))
            elif t == "type":
                text = a["text"]
                if text.isascii():
                    pg.write(text, interval=0.01)
                else:   # pyautogui can't type non-ASCII; paste it instead
                    import pyperclip
                    pyperclip.copy(text)
                    pg.hotkey("ctrl", "v")
            elif t == "key":
                pg.press(a["key"], presses=a.get("presses", 1), interval=0.05)
            elif t == "hotkey":
                pg.hotkey(*a["keys"])
            elif t == "scroll":
                if "x" in a:
                    pg.moveTo(a["x"], a["y"])
                pg.scroll(-int(a.get("amount", 3)) * 120)   # amount > 0 scrolls down, in wheel notches
            elif t == "wait":
                pass

    def ui_tree(self, scr, limit=250, budget=4.0):
        import ctypes
        try:   # each HTTP worker thread needs COM initialised for UI Automation
            import pythoncom
            pythoncom.CoInitialize()
        except Exception:
            pass
        from pywinauto import Desktop
        d = Desktop(backend="uia")
        out = {"foreground": "", "windows": [], "elements": []}
        try:
            out["windows"] = [w.window_text() for w in d.windows() if w.window_text()][:25]
        except Exception as e:
            out["windows_error"] = str(e)
        hwnd = ctypes.windll.user32.GetForegroundWindow()
        if not hwnd:
            return out
        w = d.window(handle=hwnd)
        out["foreground"] = w.window_text()
        start = time.time()
        for el in w.descendants():
            if time.time() - start > budget or len(out["elements"]) >= limit:
                out["truncated"] = True
                break
            try:
                info = el.element_info
                name = (info.name or "").strip()
                ctype = info.control_type or ""
                if not name and ctype not in ("Edit", "Button", "CheckBox", "ComboBox"):
                    continue
                if not el.is_visible():
                    continue
                r = info.rectangle
                if r.width() <= 0 or r.height() <= 0:
                    continue
                out["elements"].append({"type": ctype, "name": name[:120],
                                        "x": (r.left + r.right) // 2 - scr["left"], "y": (r.top + r.bottom) // 2 - scr["top"],
                                        "w": r.width(), "h": r.height()})
            except Exception:
                continue
        return out


class FakeBackend:
    """For tests on machines without a desktop: draws a fake screen, records actions."""

    def __init__(self):
        self.actions = []
        self.pos = (10, 10)
        self.size = (int(os.environ.get("FAKE_W", "1920")), int(os.environ.get("FAKE_H", "1080")))

    def screen(self):
        return {"left": 0, "top": 0, "w": self.size[0], "h": self.size[1]}

    def grab(self):
        from PIL import Image, ImageDraw
        img = Image.new("RGB", self.size, (20, 60, 120))
        ImageDraw.Draw(img).text((40, 40), f"FAKE DESKTOP actions={len(self.actions)}", fill=(255, 255, 255))
        return img, self.screen()

    def cursor(self):
        return self.pos

    def do(self, a, scr):
        self.actions.append(a)
        if "x" in a:
            self.pos = (a["x"], a["y"])

    def ui_tree(self, scr, **_):
        return {"foreground": "Fake Window", "windows": ["Fake Window"],
                "elements": [{"type": "Button", "name": "OK", "x": 960, "y": 540, "w": 80, "h": 30}]}


# ---------------------------------------------------------------- actions
ACTIONS = {"click", "double_click", "right_click", "move", "drag", "type", "key", "hotkey", "scroll", "wait"}


def parse_action(body, scr):
    """Validate an action and turn its coordinates into screen pixels."""
    t = str(body.get("type", ""))
    if t not in ACTIONS:
        raise ValueError(f"unknown action type {t!r}")
    a = {"type": t}
    norm = body.get("space") == "norm"

    def coord(xk, yk):
        x, y = float(body[xk]), float(body[yk])
        if norm:
            x, y = x * scr["w"], y * scr["h"]
        x, y = int(round(x)), int(round(y))
        x, y = min(max(x, 0), scr["w"] - 1), min(max(y, 0), scr["h"] - 1)
        return x + scr["left"], y + scr["top"]

    needs_xy = t in ("click", "double_click", "right_click", "move", "drag")
    if needs_xy or (t == "scroll" and "x" in body and "y" in body):
        if "x" not in body or "y" not in body:
            raise ValueError(f"{t} needs x and y")
        a["x"], a["y"] = coord("x", "y")
    if t == "drag":
        if "x2" not in body or "y2" not in body:
            raise ValueError("drag needs x2 and y2")
        a["x2"], a["y2"] = coord("x2", "y2")
    if body.get("button") in ("left", "right", "middle"):
        a["button"] = body["button"]
    if t == "type":
        text = str(body.get("text", ""))
        if not text:
            raise ValueError("type needs text")
        a["text"] = text[:5000]
    if t == "key":
        keys = split_keys(body.get("key") or body.get("keys") or "")
        if not keys:
            raise ValueError("key needs key")
        if len(keys) > 1:
            a = {"type": "hotkey", "keys": keys}
        else:
            a["key"] = keys[0]
            a["presses"] = min(max(int(body.get("presses", 1)), 1), 50)
    if t == "hotkey":
        keys = split_keys(body.get("keys") or body.get("key") or "")
        if not keys:
            raise ValueError("hotkey needs keys")
        a["keys"] = keys
    if t == "scroll":
        a["amount"] = min(max(int(body.get("amount", 3)), -50), 50)
    if t == "wait":
        a["seconds"] = min(max(float(body.get("seconds", 1)), 0), 10)
    return a


# ---------------------------------------------------------------- http
class Handler(BaseHTTPRequestHandler):
    server_version = "nexus-agent/" + VERSION
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        log.info("%s %s", self.address_string(), fmt % args)

    def send_json(self, status, obj):
        data = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def handle_any(self, method):
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = -1
        if n < 0 or n > MAX_BODY:
            return self.send_json(413, {"error": "body too large"})
        body = self.rfile.read(n) if n else b""
        if not self.server.auth.check(self.headers.get("Authorization", ""), method, self.path, body):
            return self.send_json(401, {"error": "unauthorized"})
        u = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        be = self.server.backend
        try:
            if method == "GET" and u.path == "/health":
                scr = be.screen()
                return self.send_json(200, {"ok": True, "version": VERSION, "screen": {"w": scr["w"], "h": scr["h"]},
                                            "backend": type(be).__name__, "ui_tree": self.server.ui_tree_ok})
            if method == "GET" and u.path == "/screenshot":
                return self.screenshot(q)
            if method == "POST" and u.path == "/action":
                req = json.loads(body or b"{}")
                scr = be.screen()
                a = parse_action(req, scr)
                if a["type"] == "wait":
                    time.sleep(a["seconds"])
                be.do(a, scr)
                log.info("action %s", {k: (v if k != "text" else f"<{len(v)} chars>") for k, v in a.items()})
                return self.send_json(200, {"ok": True, **{k: v for k, v in a.items() if k != "text"}})
            if method == "GET" and u.path == "/_test/actions" and isinstance(be, FakeBackend):
                return self.send_json(200, {"actions": be.actions})
            if method == "GET" and u.path == "/ui-tree":
                if not self.server.ui_tree_ok:
                    return self.send_json(501, {"error": "pywinauto is not installed"})
                scr = be.screen()
                tree = be.ui_tree(scr)
                tree["screen"] = {"w": scr["w"], "h": scr["h"]}
                return self.send_json(200, tree)
            return self.send_json(404, {"error": "not found"})
        except (ValueError, KeyError, TypeError, json.JSONDecodeError) as e:
            return self.send_json(400, {"error": str(e)})
        except Exception as e:   # e.g. desktop locked / session disconnected
            log.exception("request failed")
            return self.send_json(503, {"error": f"desktop not available: {e}"})

    def screenshot(self, q):
        from PIL import ImageDraw
        be = self.server.backend
        width = min(max(int(q.get("w", 1280)), 160), 3840)
        quality = min(max(int(q.get("q", 60)), 10), 95)
        img, scr = be.grab()
        if q.get("cursor", "1") != "0":
            cx, cy = be.cursor()
            cx, cy = cx - scr["left"], cy - scr["top"]
            d = ImageDraw.Draw(img)
            r = max(6, scr["w"] // 200)
            d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(255, 0, 60), width=3)
        if img.width > width:
            img = img.resize((width, round(img.height * width / img.width)))
        buf = io.BytesIO()
        img.save(buf, "JPEG", quality=quality)
        data = buf.getvalue()
        self.send_response(200)
        self.send_header("Content-Type", "image/jpeg")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Screen-Width", str(scr["w"]))
        self.send_header("X-Screen-Height", str(scr["h"]))
        self.send_header("X-Image-Width", str(img.width))
        self.send_header("X-Image-Height", str(img.height))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.handle_any("GET")

    def do_POST(self):
        self.handle_any("POST")


# ---------------------------------------------------------------- tls
def gen_cert(cert_path, key_path):
    """Self-signed certificate; NEXUS pins its SHA-256 fingerprint (NEXUS_AGENT_FINGERPRINT)."""
    import datetime
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import NameOID
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "nexus-agent")])
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
            .serial_number(x509.random_serial_number()).not_valid_before(now - datetime.timedelta(days=1))
            .not_valid_after(now + datetime.timedelta(days=3650)).sign(key, hashes.SHA256()))
    with open(key_path, "wb") as f:
        f.write(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    with open(cert_path, "wb") as f:
        f.write(cert.public_bytes(serialization.Encoding.PEM))


def fingerprint(cert_path):
    with open(cert_path, encoding="ascii") as f:
        der = ssl.PEM_cert_to_DER_cert(f.read())
    return hashlib.sha256(der).hexdigest()


def sign_header(secret, method, target, body=b""):
    import secrets
    ts, nonce = str(int(time.time())), secrets.token_hex(12)
    msg = "\n".join(["v1", ts, nonce, method.upper(), target, hashlib.sha256(body).hexdigest()])
    return f"Bearer v1.{ts}.{nonce}." + hmac.new(secret.encode(), msg.encode(), hashlib.sha256).hexdigest()


def selftest(cert):
    import http.client
    tls = os.environ.get("NEXUS_AGENT_TLS", "1") != "0" and os.path.exists(cert)
    try:
        if tls:
            ctx = ssl.create_default_context()
            ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE   # local loopback check only
            c = http.client.HTTPSConnection("127.0.0.1", PORT, timeout=5, context=ctx)
        else:
            c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=5)
        c.request("GET", "/health", headers={"Authorization": sign_header(load_secret(), "GET", "/health")})
        r = c.getresponse()
        print(f"selftest: HTTP {r.status} {r.read().decode()[:300]}")
        return 0 if r.status == 200 else 1
    except OSError as e:
        print(f"selftest: agent not reachable on port {PORT} ({e})")
        return 1


def main():
    ap = argparse.ArgumentParser(description="NEXUS desktop agent")
    ap.add_argument("--gen-cert", action="store_true", help="create cert.pem/key.pem if missing and print the fingerprint")
    ap.add_argument("--no-tls", action="store_true", help="serve plain HTTP even if cert.pem exists")
    ap.add_argument("--selftest", action="store_true", help="call this machine's running agent /health with the secret")
    args = ap.parse_args()
    cert, key = os.path.join(HOME, "cert.pem"), os.path.join(HOME, "key.pem")
    if args.gen_cert:
        if not os.path.exists(cert):
            gen_cert(cert, key)
        print("NEXUS_AGENT_FINGERPRINT=" + fingerprint(cert))
        return
    if args.selftest:
        sys.exit(selftest(cert))
    handler = logging.handlers.RotatingFileHandler(os.path.join(HOME, "agent.log"), maxBytes=1_000_000, backupCount=2)
    logging.basicConfig(level=logging.INFO, handlers=[handler, logging.StreamHandler(sys.stderr)] if sys.stderr else [handler],
                        format="%(asctime)s %(levelname)s %(message)s")
    secret = load_secret()
    if len(secret) < 24:
        log.error("NEXUS_AGENT_SECRET (or secret.txt) missing or shorter than 24 characters; refusing to start")
        sys.exit(2)
    backend = FakeBackend() if os.environ.get("NEXUS_AGENT_BACKEND") == "fake" else WindowsBackend()
    srv = ThreadingHTTPServer((BIND, PORT), Handler)
    srv.daemon_threads = True
    srv.auth, srv.backend = Auth(secret), backend
    try:
        if isinstance(backend, FakeBackend):
            srv.ui_tree_ok = True
        else:
            import pywinauto  # noqa: F401
            srv.ui_tree_ok = True
    except Exception:
        srv.ui_tree_ok = False
    tls = not args.no_tls and os.environ.get("NEXUS_AGENT_TLS", "1") != "0" and os.path.exists(cert)
    if tls:
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.minimum_version = ssl.TLSVersion.TLSv1_2
        ctx.load_cert_chain(cert, key)
        srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
    log.info("nexus-agent %s on %s://%s:%d (%s, ui-tree %s)", VERSION, "https" if tls else "http", BIND, PORT,
             type(backend).__name__, srv.ui_tree_ok)
    srv.serve_forever()


if __name__ == "__main__":
    main()
'@
[IO.File]::WriteAllText((Join-Path $InstallDir "agent.py"), $agentPy, $utf8)
$reqs = @'
mss>=9
pillow>=10
pyautogui>=0.9.54
pyperclip>=1.8
cryptography>=42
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
