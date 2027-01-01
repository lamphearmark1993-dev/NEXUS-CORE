import http from "node:http";
import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 3000);
const dataDir = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const dataFile = path.join(dataDir, "nexus.json");

// ---- Auth: one owner access key, signed session tokens ----
const ACCESS_KEY = process.env.NEXUS_ACCESS_KEY || "";
const SESSION_SECRET = process.env.SESSION_SECRET || ACCESS_KEY;
const SESSION_HOURS = 24 * 30;

const sign = (payload) => {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  return `${body}.${mac}`;
};
const verify = (token) => {
  if (!token || !SESSION_SECRET) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
  const a = Buffer.from(mac), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const payload = JSON.parse(Buffer.from(body, "base64url").toString());
  return payload.exp > Date.now() ? payload : null;
};
const safeEqual = (x, y) => {
  const a = Buffer.from(String(x)), b = Buffer.from(String(y));
  return a.length === b.length && timingSafeEqual(a, b);
};

// Simple login rate limit: 10 attempts / 15 min per IP
const attempts = new Map();
const rateLimited = (ip) => {
  const now = Date.now(), win = 15 * 60 * 1000;
  const list = (attempts.get(ip) || []).filter((t) => now - t < win);
  list.push(now);
  attempts.set(ip, list);
  return list.length > 10;
};

// ---- Storage: JSON file (swap for PostgreSQL later, see db/schema.sql) ----
const seedProjects = [
  { id: "worldsphere", name: "WORLDSPHERE", area: "Product engineering", status: "Planning" },
  { id: "lace-theory", name: "LACE THEORY", area: "Product and manufacturing", status: "Planning" },
  { id: "rollforge", name: "ROLLFORGE", area: "Collectibles and commerce", status: "Planning" },
  { id: "break-the-barrier", name: "BREAK THE BARRIER", area: "Game development", status: "Planning" },
  { id: "next-gen-ai", name: "Next-Generation AI Technologies", area: "AI research and development", status: "Architecture" }
];
let db;
// Optional PostgreSQL (DATABASE_URL): the workspace is kept as one JSON row, with the file as fallback.
let pgPool = null;
if (process.env.DATABASE_URL) {
  try {
    const { default: pg } = await import("pg");
    pgPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 3 });
    await pgPool.query("CREATE TABLE IF NOT EXISTS nexus_state (id TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
  } catch (e) { console.error("PostgreSQL unavailable, using file storage:", e.message); pgPool = null; }
}
const load = async () => {
  try {
    if (pgPool) {
      const r = await pgPool.query("SELECT data FROM nexus_state WHERE id = 'main'");
      if (r.rows[0]) db = r.rows[0].data;
    }
    if (!db) db = JSON.parse(await readFile(dataFile, "utf8"));
  } catch { /* fresh start */ }
  db ||= { projects: seedProjects, tasks: [], chat: [], docs: [] };
  db.docs ||= [];
  await save();
};
const save = async () => {
  if (pgPool) {
    try {
      await pgPool.query("INSERT INTO nexus_state (id, data, updated_at) VALUES ('main', $1, NOW()) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()", [JSON.stringify(db)]);
      return;
    } catch (e) { console.error("PostgreSQL save failed, writing file:", e.message); }
  }
  await mkdir(dataDir, { recursive: true });
  const tmp = dataFile + ".tmp";
  await writeFile(tmp, JSON.stringify(db, null, 2));
  await rename(tmp, dataFile);
};

const STATUSES = ["backlog", "todo", "doing", "done"];
const PRIORITIES = ["low", "normal", "high"];
const clean = (s, max = 500) => String(s ?? "").trim().slice(0, max);

const addTask = ({ project_id, title, description, priority, due }) => {
  if (!db.projects.find((p) => p.id === project_id)) throw new Error(`Unknown project: ${project_id}`);
  const t = {
    id: randomUUID(), project_id, title: clean(title, 200), description: clean(description, 2000),
    status: "todo", priority: PRIORITIES.includes(priority) ? priority : "normal",
    due: due ? clean(due, 40) : null, created_at: new Date().toISOString()
  };
  if (!t.title) throw new Error("Task title required");
  db.tasks.push(t);
  return t;
};
const updateTask = (id, fields) => {
  const t = db.tasks.find((x) => x.id === id);
  if (!t) throw new Error("Task not found");
  if (fields.status && STATUSES.includes(fields.status)) t.status = fields.status;
  if (fields.priority && PRIORITIES.includes(fields.priority)) t.priority = fields.priority;
  if (fields.title) t.title = clean(fields.title, 200);
  if (fields.description !== undefined) t.description = clean(fields.description, 2000);
  if (fields.due !== undefined) t.due = fields.due ? clean(fields.due, 40) : null;
  t.updated_at = new Date().toISOString();
  return t;
};

// ---- Documents: text files directly, PDFs/images/Office via Azure Document Intelligence (free F0: 500 pages/mo) ----
const DI_ENDPOINT = (process.env.DOCINTEL_ENDPOINT || "").replace(/\/$/, "");
const DI_KEY = process.env.DOCINTEL_KEY || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const extractText = async (name, mime, b64) => {
  if (/^text\/|json|csv|markdown|xml/.test(mime) || /\.(txt|md|csv|json)$/i.test(name)) return Buffer.from(b64, "base64").toString("utf8");
  if (!DI_ENDPOINT || !DI_KEY) throw new Error("Document reading isn't configured (DOCINTEL_ENDPOINT / DOCINTEL_KEY).");
  const r = await fetch(`${DI_ENDPOINT}/documentintelligence/documentModels/prebuilt-read:analyze?api-version=2024-11-30`, {
    method: "POST", headers: { "Content-Type": "application/json", "Ocp-Apim-Subscription-Key": DI_KEY },
    body: JSON.stringify({ base64Source: b64 })
  });
  if (r.status !== 202) throw new Error(`Document Intelligence error ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const op = r.headers.get("operation-location");
  for (let i = 0; i < 60; i++) {
    await sleep(2000);
    const j = await (await fetch(op, { headers: { "Ocp-Apim-Subscription-Key": DI_KEY } })).json();
    if (j.status === "succeeded") return j.analyzeResult?.content || "";
    if (j.status === "failed") throw new Error("Document could not be read.");
  }
  throw new Error("Document reading timed out.");
};
const addDoc = async ({ name, mime, data, project_id }) => {
  const title = clean(name, 200) || "Untitled";
  const text = (await extractText(title, String(mime || ""), String(data || ""))).slice(0, 200_000);
  const d = { id: randomUUID(), title, project_id: db.projects.find((p) => p.id === project_id) ? project_id : null,
    chars: text.length, text, created_at: new Date().toISOString() };
  db.docs.push(d);
  return d;
};
const docMeta = ({ text, ...m }) => m;
const searchDocs = (query) => {
  const words = clean(query, 200).toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  return db.docs.map((d) => {
    const lower = d.text.toLowerCase();
    const score = words.reduce((n, w) => n + (lower.split(w).length - 1), 0);
    const at = Math.max(0, lower.indexOf(words.find((w) => lower.includes(w)) || "") - 300);
    return { id: d.id, title: d.title, score, snippet: d.text.slice(at, at + 800) };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 5);
};

// ---- AI: Azure OpenAI chat with task + document tools ----
const AZ_ENDPOINT = (process.env.AZURE_OPENAI_ENDPOINT || "").replace(/\/$/, "");
const AZ_KEY = process.env.AZURE_OPENAI_API_KEY || "";
const AZ_DEPLOYMENT = process.env.AZURE_OPENAI_DEPLOYMENT || "";
const AZ_VERSION = process.env.AZURE_OPENAI_API_VERSION || "2024-10-21";
// Optional: any OpenAI-compatible chat URL (e.g. Azure AI Foundry models endpoint .../models/chat/completions?api-version=2024-05-01-preview)
const AI_CHAT_URL = process.env.AI_CHAT_URL || "";
// Model catalog. Default model comes from the AZURE_* settings. Add more with NEXUS_MODELS (JSON array):
// [{"id":"deepseek","label":"DeepSeek V3","url":"https://<foundry>.services.ai.azure.com/models/chat/completions?api-version=2024-05-01-preview","model":"DeepSeek-V3-0324","key_env":"FOUNDRY_KEY"},
//  {"id":"claude","label":"Claude","url":"https://api.anthropic.com/v1/chat/completions","model":"claude-sonnet-4-5","key_env":"ANTHROPIC_API_KEY"},
//  {"id":"gemini","label":"Gemini","url":"https://generativelanguage.googleapis.com/v1beta/openai/chat/completions","model":"gemini-2.5-flash","key_env":"GEMINI_API_KEY"}]
// Every entry must speak the OpenAI chat/completions format (Azure, Foundry, Anthropic and Gemini all offer it).
const MODELS = [];
if (AZ_KEY && (AI_CHAT_URL || (AZ_ENDPOINT && AZ_DEPLOYMENT))) MODELS.push({
  id: "default", label: process.env.DEFAULT_MODEL_LABEL || AZ_DEPLOYMENT || "Default",
  url: AI_CHAT_URL || `${AZ_ENDPOINT}/openai/deployments/${AZ_DEPLOYMENT}/chat/completions?api-version=${AZ_VERSION}`,
  model: AI_CHAT_URL ? AZ_DEPLOYMENT : undefined, key: AZ_KEY
});
try {
  for (const m of JSON.parse(process.env.NEXUS_MODELS || "[]")) {
    const key = process.env[m.key_env] || "";
    if (m.id && m.url && key) MODELS.push({ id: String(m.id), label: String(m.label || m.id), url: m.url, model: m.model, key, vision: m.vision !== false });
  }
} catch (e) { console.error("NEXUS_MODELS is not valid JSON:", e.message); }
const aiReady = () => MODELS.length > 0;
const pickModel = (id) => MODELS.find((m) => m.id === id) || MODELS[0];

const tools = [
  { type: "function", function: {
    name: "add_task", description: "Create a task in one of the user's projects.",
    parameters: { type: "object", properties: {
      project_id: { type: "string", enum: seedProjects.map((p) => p.id) },
      title: { type: "string" }, description: { type: "string" },
      priority: { type: "string", enum: PRIORITIES }, due: { type: "string", description: "YYYY-MM-DD" }
    }, required: ["project_id", "title"] } } },
  { type: "function", function: {
    name: "update_task", description: "Change a task's status, priority, title, description or due date.",
    parameters: { type: "object", properties: {
      id: { type: "string" }, status: { type: "string", enum: STATUSES },
      priority: { type: "string", enum: PRIORITIES }, title: { type: "string" },
      description: { type: "string" }, due: { type: "string" }
    }, required: ["id"] } } },
  { type: "function", function: {
    name: "search_documents", description: "Search the user's uploaded documents for a topic; returns matching snippets.",
    parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } } },
  { type: "function", function: {
    name: "read_document", description: "Read the text of one uploaded document by id.",
    parameters: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } } }
];

const systemPrompt = () => {
  const lines = db.projects.map((p) => {
    const ts = db.tasks.filter((t) => t.project_id === p.id && t.status !== "done");
    const list = ts.map((t) => `    - [${t.status}] ${t.title} (id ${t.id}, ${t.priority}${t.due ? ", due " + t.due : ""})`).join("\n");
    return `- ${p.name} (id ${p.id}) — ${p.area}, status ${p.status}\n${list || "    (no open tasks)"}`;
  }).join("\n");
  return `You are NEXUS, the AI core of the user's project control center. Today is ${new Date().toISOString().slice(0, 10)}.
Be direct and practical. Help plan, break work into tasks, and keep projects moving.
When the user asks you to add, plan, or change tasks, use the tools. Confirm briefly what you changed.
Projects and open tasks:
${lines}
Uploaded documents (use search_documents / read_document to look inside):
${db.docs.map((d) => `- ${d.title} (id ${d.id})`).join("\n") || "(none)"}
When the user sends a photo, describe and use what you see.`;
};

const callAzure = async (messages, model) => {
  const isAnthropic = model.url.includes("anthropic.com");
  const r = await fetch(model.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${model.key}`,
      ...(isAnthropic ? { "x-api-key": model.key, "anthropic-version": "2023-06-01" } : { "api-key": model.key }) },
    body: JSON.stringify({ ...(model.model ? { model: model.model } : {}), messages, tools, tool_choice: "auto", max_tokens: 1500 })
  });
  if (!r.ok) throw new Error(`${model.label} error ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return (await r.json()).choices[0].message;
};

const chat = async (userText, image, modelId) => {
  const model = pickModel(modelId);
  db.chat.push({ role: "user", content: userText + (image ? " [photo]" : ""), at: new Date().toISOString() });
  if (!aiReady()) {
    const reply = "My AI brain isn't connected yet. Add AZURE_OPENAI_ENDPOINT, AZURE_OPENAI_API_KEY and AZURE_OPENAI_DEPLOYMENT to the app settings.";
    db.chat.push({ role: "assistant", content: reply, at: new Date().toISOString() });
    await save();
    return { reply, changes: [] };
  }
  const history = db.chat.slice(-20).map(({ role, content }) => ({ role, content }));
  const messages = [{ role: "system", content: systemPrompt() }, ...history];
  if (image) messages[messages.length - 1] = { role: "user", content: [{ type: "text", text: userText || "What's in this photo?" }, { type: "image_url", image_url: { url: image } }] };
  const changes = [];
  for (let i = 0; i < 5; i++) {
    const msg = await callAzure(messages, model);
    if (!msg.tool_calls?.length) {
      db.chat.push({ role: "assistant", content: msg.content || "", model: model.label, at: new Date().toISOString() });
      await save();
      return { reply: msg.content || "", model: model.label, changes };
    }
    messages.push(msg);
    for (const call of msg.tool_calls) {
      let result;
      try {
        const args = JSON.parse(call.function.arguments || "{}");
        const fn = call.function.name;
        if (fn === "search_documents") result = { ok: true, results: searchDocs(args.query) };
        else if (fn === "read_document") {
          const d = db.docs.find((x) => x.id === args.id);
          result = d ? { ok: true, title: d.title, text: d.text.slice(0, 15000) } : { ok: false, error: "Not found" };
        } else {
          const t = fn === "add_task" ? addTask(args) : updateTask(args.id, args);
          changes.push({ action: fn, task: t });
          result = { ok: true, task: t };
        }
      } catch (e) { result = { ok: false, error: e.message }; }
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }
  await save();
  return { reply: "Done.", changes };
};

// ---- Voice: Azure Speech neural text-to-speech (free F0: 0.5M characters/mo) ----
const SPEECH_KEY = process.env.SPEECH_KEY || "";
const SPEECH_REGION = process.env.SPEECH_REGION || "";
const SPEECH_VOICE = process.env.SPEECH_VOICE || "en-US-AndrewMultilingualNeural";
const xmlEsc = (t) => t.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]);
const tts = async (text) => {
  const r = await fetch(`https://${SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: { "Ocp-Apim-Subscription-Key": SPEECH_KEY, "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "nexus-core" },
    body: `<speak version="1.0" xml:lang="en-US"><voice name="${SPEECH_VOICE}">${xmlEsc(text.slice(0, 3000))}</voice></speak>`
  });
  if (!r.ok) throw new Error(`Speech error ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
};

// ---- HTTP ----
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".css": "text/css" };
const headers = (type) => ({
  "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY",
  "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; media-src 'self' blob:"
});
const json = (res, status, obj) => { res.writeHead(status, headers("application/json; charset=utf-8")); res.end(JSON.stringify(obj)); };
const readBody = (req, limit = 100_000) => new Promise((resolve, reject) => {
  let s = ""; req.on("data", (c) => { s += c; if (s.length > limit) { reject(new Error("Body too large")); req.destroy(); } });
  req.on("end", () => { try { resolve(s ? JSON.parse(s) : {}); } catch { reject(new Error("Invalid JSON")); } });
});

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  const p = url.pathname;
  try {
    if (p === "/api/health") return json(res, 200, { ok: true, app: "NEXUS CORE", ai: aiReady(), docs: Boolean(DI_ENDPOINT && DI_KEY), voice: Boolean(SPEECH_KEY && SPEECH_REGION), db: pgPool ? "postgres" : "file", auth: Boolean(ACCESS_KEY) });

    if (p === "/api/login" && req.method === "POST") {
      const ip = req.headers["x-forwarded-for"]?.split(",")[0] || req.socket.remoteAddress;
      if (rateLimited(ip)) return json(res, 429, { error: "Too many attempts. Try again later." });
      if (!ACCESS_KEY) return json(res, 500, { error: "NEXUS_ACCESS_KEY is not set on the server." });
      const { key } = await readBody(req);
      if (!safeEqual(key || "", ACCESS_KEY)) return json(res, 401, { error: "Wrong access key." });
      return json(res, 200, { token: sign({ sub: "owner", exp: Date.now() + SESSION_HOURS * 3600e3 }) });
    }

    if (p.startsWith("/api/")) {
      const token = (req.headers.authorization || "").replace(/^Bearer /, "");
      if (!verify(token)) return json(res, 401, { error: "Sign in required." });

      if (p === "/api/projects" && req.method === "GET") return json(res, 200, db.projects);
      if (p === "/api/tasks" && req.method === "GET") return json(res, 200, db.tasks);
      if (p === "/api/tasks" && req.method === "POST") { const t = addTask(await readBody(req)); await save(); return json(res, 201, t); }
      const m = p.match(/^\/api\/tasks\/([\w-]+)$/);
      if (m && req.method === "PATCH") { const t = updateTask(m[1], await readBody(req)); await save(); return json(res, 200, t); }
      if (m && req.method === "DELETE") { db.tasks = db.tasks.filter((t) => t.id !== m[1]); await save(); return json(res, 200, { ok: true }); }
      if (p === "/api/chat" && req.method === "GET") return json(res, 200, db.chat.slice(-50));
      if (p === "/api/chat" && req.method === "POST") {
        const { message, image, model } = await readBody(req, 8_000_000);
        const text = clean(message, 4000);
        const img = typeof image === "string" && /^data:image\/(png|jpe?g|webp|gif);base64,/.test(image) ? image : null;
        if (!text && !img) return json(res, 400, { error: "Message required" });
        return json(res, 200, await chat(text, img, model));
      }
      if (p === "/api/tts" && req.method === "POST") {
        if (!SPEECH_KEY || !SPEECH_REGION) return json(res, 501, { error: "Speech not configured" });
        const { text } = await readBody(req);
        const audio = await tts(clean(text, 3000));
        res.writeHead(200, { ...headers("audio/mpeg"), "Content-Length": audio.length });
        return res.end(audio);
      }
      if (p === "/api/models" && req.method === "GET") return json(res, 200, MODELS.map(({ id, label }) => ({ id, label })));
      if (p === "/api/docs" && req.method === "GET") return json(res, 200, db.docs.map(docMeta));
      if (p === "/api/docs" && req.method === "POST") { const d = await addDoc(await readBody(req, 20_000_000)); await save(); return json(res, 201, docMeta(d)); }
      const dm = p.match(/^\/api\/docs\/([\w-]+)$/);
      if (dm && req.method === "DELETE") { db.docs = db.docs.filter((d) => d.id !== dm[1]); await save(); return json(res, 200, { ok: true }); }
      return json(res, 404, { error: "Not found" });
    }

    // Static files
    const file = p === "/" ? "index.html" : p.slice(1);
    const full = path.join(publicDir, path.normalize(file));
    if (!full.startsWith(publicDir)) return json(res, 403, { error: "Forbidden" });
    const body = await readFile(full);
    res.writeHead(200, headers(MIME[path.extname(full)] || "application/octet-stream"));
    return res.end(body);
  } catch (e) {
    if (e.code === "ENOENT") return json(res, 404, { error: "Not found" });
    return json(res, 400, { error: e.message });
  }
});

await load();
server.listen(port, host, () => console.log(`NEXUS CORE on http://${host}:${port} · AI ${aiReady() ? "connected" : "not configured"}`));
