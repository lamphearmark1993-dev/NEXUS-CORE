import { spawn, execFileSync } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const AGENT_PY = path.join(ROOT, "vm/nexus-agent/agent.py");
export const PY = process.env.PYTHON || "python3";
export const ACCESS_KEY = "local-test-key-123";
export const AGENT_SECRET = "test-agent-secret-0123456789abcdef";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const freePort = () => new Promise((r) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
const procs = [];
export const killAll = () => { for (const p of procs) try { p.kill(); } catch { /* gone */ } };
process.on("exit", killAll);

async function waitFor(fn, ms = 10000) {
  const end = Date.now() + ms; let last;
  while (Date.now() < end) { try { if (await fn()) return; } catch (e) { last = e; } await sleep(100); }
  throw new Error("timed out waiting" + (last ? ": " + last.message : ""));
}
const portOpen = (port) => new Promise((r) => { const s = net.connect(port, "127.0.0.1"); s.on("connect", () => { s.end(); r(true); }); s.on("error", () => r(false)); });

// Fake VM agent = the real agent.py with its fake backend (fake screen, records actions)
export async function startFakeAgent({ tls = false } = {}) {
  const port = await freePort();
  const home = mkdtempSync(path.join(os.tmpdir(), "nexus-agent-"));
  const env = { ...process.env, NEXUS_AGENT_BACKEND: "fake", NEXUS_AGENT_SECRET: AGENT_SECRET, NEXUS_AGENT_PORT: String(port), NEXUS_AGENT_BIND: "127.0.0.1", NEXUS_AGENT_HOME: home };
  let fingerprint = "";
  if (tls) fingerprint = execFileSync(PY, [AGENT_PY, "--gen-cert"], { env }).toString().match(/=(\w+)/)[1];
  const p = spawn(PY, [AGENT_PY, ...(tls ? [] : ["--no-tls"])], { env, stdio: ["ignore", "ignore", "pipe"] });
  let err = ""; p.stderr.on("data", (c) => (err += c));
  procs.push(p);
  await waitFor(() => portOpen(port)).catch((e) => { throw new Error(e.message + "\n" + err); });
  return { port, url: `${tls ? "https" : "http"}://127.0.0.1:${port}`, fingerprint, proc: p, home, log: () => err };
}

export async function startServer(extraEnv = {}) {
  const port = await freePort();
  const dataDir = mkdtempSync(path.join(os.tmpdir(), "nexus-data-"));
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(port), HOST: "127.0.0.1", DATA_DIR: dataDir,
    NEXUS_ACCESS_KEY: ACCESS_KEY, AGENT_SETTLE_MS: "0", ...extraEnv };
  const p = spawn(process.execPath, [path.join(ROOT, "src/server.js")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let out = ""; p.stdout.on("data", (c) => (out += c)); p.stderr.on("data", (c) => (out += c));
  procs.push(p);
  const base = `http://127.0.0.1:${port}`;
  await waitFor(async () => (await fetch(base + "/api/health")).ok).catch((e) => { throw new Error(e.message + "\n" + out); });
  const { token } = await (await fetch(base + "/api/login", { method: "POST", body: JSON.stringify({ key: ACCESS_KEY }) })).json();
  const api = async (p2, opts = {}) => {
    const r = await fetch(base + p2, { ...opts, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(opts.headers || {}) } });
    const ct = r.headers.get("content-type") || "";
    return { status: r.status, headers: r.headers, body: ct.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  };
  return { base, token, api, proc: p, dataDir, log: () => out };
}

// POST /api/agent/run and collect SSE events until the stream ends
export async function run(srv, body, onEvent) {
  const r = await fetch(srv.base + "/api/agent/run", { method: "POST", headers: { Authorization: `Bearer ${srv.token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.headers.get("content-type")?.includes("event-stream")) return { status: r.status, error: (await r.json()).error, events: [] };
  const events = []; const dec = new TextDecoder(); let buf = "";
  for await (const chunk of r.body) {
    buf += dec.decode(chunk, { stream: true }); let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (line.startsWith("data: ")) { const ev = JSON.parse(line.slice(6)); events.push(ev); onEvent?.(ev); }
    }
  }
  const end = events.find((e) => e.type === "end");
  return { status: r.status, events, end, session: events.find((e) => e.type === "session")?.session };
}
export const agentActions = async (agent) => {
  const { signHeader } = await import("./sign.mjs");
  const r = await fetch(`${agent.url}/_test/actions`, { headers: { Authorization: signHeader("GET", "/_test/actions") } });
  return (await r.json()).actions;
};
