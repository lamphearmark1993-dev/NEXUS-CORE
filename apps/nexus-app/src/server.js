import http from "node:http";
import tls from "node:tls";
import net from "node:net";
import { readFile, writeFile, mkdir, rename, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { randomUUID, randomBytes, createHash, createHmac, timingSafeEqual } from "node:crypto";
import path from "node:path";
import { evaluateTokenSession, integrationStates, registrySummary, recordAudit, auditTrail } from "./governance.mjs";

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
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString());
    return payload.exp > Date.now() ? payload : null;
  } catch { return null; }
};
const safeEqual = (x, y) => {
  const a = Buffer.from(String(x)), b = Buffer.from(String(y));
  return a.length === b.length && timingSafeEqual(a, b);
};

// Simple login rate limit: 10 attempts / 15 min per IP
const attempts = new Map();
const clientIp = (req) => {
  const raw = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket.remoteAddress || "";
  const v6 = raw.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (v6) return v6[1];
  return /^[\d.]+:\d+$/.test(raw) ? raw.replace(/:\d+$/, "") : raw; // Azure App Service appends the client port
};
const rateLimited = (ip) => {
  const now = Date.now(), win = 15 * 60 * 1000;
  if (attempts.size > 5000) for (const [k, v] of attempts) if (!v.some((t) => now - t < win)) attempts.delete(k);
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
  db.audit ||= [];
  db.agent ||= { sessions: [] };
  for (const s of db.agent.sessions) if (s.status === "running") s.status = "interrupted"; // server restarted mid-run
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
// Model catalog (first configured = default). Every provider speaks the OpenAI chat/completions format.
//   Azure OpenAI   AZURE_OPENAI_* (above)                          id "default"
//   Azure DeepSeek AZURE_DEEPSEEK_ENDPOINT / _KEY / _DEPLOYMENT     id "deepseek" (text-only unless AZURE_DEEPSEEK_VISION=1)
//   Google Gemini  GEMINI_API_KEY [, GEMINI_MODEL]                 id "gemini"
//   GitHub Models  GITHUB_MODELS_TOKEN [, GITHUB_MODELS_MODEL]     id "github:<model>" (comma-separate several models);
//                  plus models found in the GitHub Models catalog at startup matching GITHUB_MODELS_DISCOVER (default "deepseek")
//                  NOTE: GitHub announced GitHub Models' retirement on 2026-07-30; if the catalog doesn't answer, nothing is added.
//   DeepSeek API   DEEPSEEK_API_KEY [, DEEPSEEK_MODEL=deepseek-chat] id "deepseek-api" (api.deepseek.com, text-only)
// The Agent falls back to AGENT_FALLBACK_MODEL (default "gemini", vision) when the picked model errors or can't see the screen.
// More with NEXUS_MODELS (JSON array):
// [{"id":"claude","label":"Claude","url":"https://api.anthropic.com/v1/chat/completions","model":"claude-sonnet-4-5","key_env":"ANTHROPIC_API_KEY"}]
// Set "vision": false on an entry for text-only models (the Agent then reads the screen's accessibility tree instead).
const MODELS = [];
const addModel = (m) => { if (m.key && m.url && !MODELS.some((x) => x.id === m.id)) MODELS.push({ vision: true, ...m }); };
if (AZ_KEY && (AI_CHAT_URL || (AZ_ENDPOINT && AZ_DEPLOYMENT))) addModel({
  id: "default", provider: "Azure OpenAI", label: process.env.DEFAULT_MODEL_LABEL || AZ_DEPLOYMENT || "Default",
  url: AI_CHAT_URL || `${AZ_ENDPOINT}/openai/deployments/${AZ_DEPLOYMENT}/chat/completions?api-version=${AZ_VERSION}`,
  model: AI_CHAT_URL ? AZ_DEPLOYMENT : undefined, key: AZ_KEY, vision: process.env.AZURE_OPENAI_VISION !== "0"
});
// Azure AI Foundry / Azure OpenAI URL forms: .../models (Foundry inference), .../openai/v1, .../openai/deployments/<name>,
// a full .../chat/completions URL, or just the resource root (uses the openai/deployments path).
const azureChatUrl = (endpoint, deployment, version) => {
  const ep = String(endpoint || "").replace(/\/+$/, "");
  if (/\/chat\/completions(\?|$)/.test(ep)) return { url: ep, model: deployment || undefined };
  if (/\/openai\/deployments\/[^/]+$/.test(ep)) return { url: `${ep}/chat/completions?api-version=${version || "2024-10-21"}` };
  if (/\/openai\/v1$/.test(ep)) return { url: `${ep}/chat/completions`, model: deployment };
  if (/\/models$/.test(ep)) return { url: `${ep}/chat/completions?api-version=${version || "2024-05-01-preview"}`, model: deployment };
  return { url: `${ep}/openai/deployments/${deployment}/chat/completions?api-version=${version || "2024-10-21"}` };
};
if (process.env.AZURE_DEEPSEEK_ENDPOINT && process.env.AZURE_DEEPSEEK_KEY) {
  const dep = process.env.AZURE_DEEPSEEK_DEPLOYMENT || "DeepSeek-V3-0324";
  addModel({ id: "deepseek", provider: "Azure DeepSeek", label: process.env.AZURE_DEEPSEEK_LABEL || dep, key: process.env.AZURE_DEEPSEEK_KEY,
    ...azureChatUrl(process.env.AZURE_DEEPSEEK_ENDPOINT, dep, process.env.AZURE_DEEPSEEK_API_VERSION), vision: process.env.AZURE_DEEPSEEK_VISION === "1" });
}
const GEMINI_BASE = (process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai").replace(/\/+$/, "");
if (process.env.GEMINI_API_KEY) addModel({ id: "gemini", provider: "Google Gemini", label: `Gemini (${process.env.GEMINI_MODEL || "gemini-2.5-flash"})`,
  url: `${GEMINI_BASE}/chat/completions`, model: process.env.GEMINI_MODEL || "gemini-2.5-flash", key: process.env.GEMINI_API_KEY, autoModel: !process.env.GEMINI_MODEL });
const GH_BASE = (process.env.GITHUB_MODELS_ENDPOINT || "https://models.github.ai/inference").replace(/\/+$/, "");
if (process.env.GITHUB_MODELS_TOKEN) {
  const base = GH_BASE;
  const textOnly = (process.env.GITHUB_MODELS_TEXT_ONLY || "").split(",").map((x) => x.trim()).filter(Boolean);
  for (const m of (process.env.GITHUB_MODELS_MODEL || "openai/gpt-4.1").split(",").map((x) => x.trim()).filter(Boolean))
    addModel({ id: `github:${m}`, provider: "GitHub Models", label: `GitHub ${m}`, url: `${base}/chat/completions`, model: m,
      key: process.env.GITHUB_MODELS_TOKEN, vision: !/deepseek/i.test(m) && !textOnly.includes(m) });
}
if (process.env.DEEPSEEK_API_KEY) addModel({ id: "deepseek-api", provider: "DeepSeek", label: `DeepSeek (${process.env.DEEPSEEK_MODEL || "deepseek-chat"})`,
  url: `${(process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/+$/, "")}/chat/completions`, model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
  key: process.env.DEEPSEEK_API_KEY, vision: false });
try {
  for (const m of JSON.parse(process.env.NEXUS_MODELS || "[]")) {
    const key = process.env[m.key_env] || "";
    if (m.id && m.url && key) addModel({ id: String(m.id), provider: String(m.provider || "Custom"), label: String(m.label || m.id), url: m.url, model: m.model, key, vision: m.vision !== false });
  }
} catch (e) { console.error("NEXUS_MODELS is not valid JSON:", e.message); }
// GitHub Models catalog: add the models matching GITHUB_MODELS_DISCOVER (e.g. deepseek/DeepSeek-V3-0324, deepseek/DeepSeek-R1)
// and take each model's real image support from the catalog instead of guessing from its name.
const discoverGitHub = async () => {
  const token = process.env.GITHUB_MODELS_TOKEN;
  if (!token) return;
  const catalog = process.env.GITHUB_MODELS_CATALOG || GH_BASE.replace(/\/inference$/, "") + "/catalog/models";
  const wantSrc = process.env.GITHUB_MODELS_DISCOVER ?? "deepseek", want = new RegExp(wantSrc || "^$", "i");
  try {
    const r = await fetch(catalog, { headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }, signal: AbortSignal.timeout(10_000) });
    const list = r.ok ? await r.json().catch(() => null) : null;
    if (!Array.isArray(list)) return console.log(`GitHub Models catalog unavailable (${r.status}); using only GITHUB_MODELS_MODEL.`);
    const at = MODELS.findIndex((m) => m.provider === "GitHub Models");
    const found = [];
    for (const c of list) {
      const id = String(c.id || ""); if (!id) continue;
      const vision = Array.isArray(c.supported_input_modalities) ? c.supported_input_modalities.includes("image") : undefined;
      const have = MODELS.find((m) => m.id === `github:${id}`);
      if (have) { if (vision !== undefined) have.vision = vision; continue; }
      if (!wantSrc || !want.test(id)) continue;
      found.push({ id: `github:${id}`, provider: "GitHub Models", label: `GitHub ${c.name || id}`, url: `${GH_BASE}/chat/completions`, model: id, key: token,
        vision: Boolean(vision), tools: !Array.isArray(c.capabilities) || c.capabilities.includes("tool-calling") });
    }
    MODELS.splice(at >= 0 ? at + MODELS.filter((m) => m.provider === "GitHub Models").length : MODELS.length, 0, ...found.filter((m, i, a) => a.findIndex((x) => x.id === m.id) === i));
    if (found.length) console.log("GitHub Models added:", found.map((m) => m.model).join(", "));
  } catch (e) { console.log("GitHub Models catalog unavailable:", e.message); }
};
// Gemini without GEMINI_MODEL: use the newest stable "gemini-N-flash" the key can see (falls back to gemini-2.5-flash).
const discoverGemini = async () => {
  const g = MODELS.find((m) => m.id === "gemini" && m.autoModel);
  if (!g) return;
  try {
    const r = await fetch(`${GEMINI_BASE}/models`, { headers: { Authorization: `Bearer ${g.key}` }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return;
    const best = ((await r.json()).data || []).map((x) => String(x.id || "").replace(/^models\//, ""))
      .map((id) => ({ id, v: id.match(/^gemini-(\d+(?:\.\d+)?)-flash$/)?.[1] })).filter((x) => x.v)
      .sort((a, b) => Number(b.v) - Number(a.v))[0];
    if (best && best.id !== g.model) { g.model = best.id; g.label = `Gemini (${best.id})`; console.log("Gemini model:", best.id); }
  } catch { /* keep the default */ }
};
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

const callAzure = async (messages, model, toolList = tools, { signal, maxTokens = 1500 } = {}) => {
  const host = new URL(model.url).hostname;
  const isAzure = /\.azure\.com$/.test(host) || /\.azure-api\.net$/.test(host);
  const isAnthropic = host.endsWith("anthropic.com");
  const authHeaders = isAzure ? { "api-key": model.key }
    : isAnthropic ? { Authorization: `Bearer ${model.key}`, "x-api-key": model.key, "anthropic-version": "2023-06-01" }
    : { Authorization: `Bearer ${model.key}` };
  const timeout = AbortSignal.timeout(120_000);
  const r = await fetch(model.url, {
    method: "POST", signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { "Content-Type": "application/json", ...authHeaders },
    body: JSON.stringify({ ...(model.model ? { model: model.model } : {}), messages, ...(model.tools === false ? {} : { tools: toolList, tool_choice: "auto" }), max_tokens: maxTokens })
  });
  if (!r.ok) throw new Error(`${model.label} error ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const msg = (await r.json()).choices?.[0]?.message;
  if (!msg) throw new Error(`${model.label} returned no message`);
  if (typeof msg.content === "string") msg.content = msg.content.replace(/<think>[\s\S]*?<\/think>/g, "").trim(); // DeepSeek-R1 style reasoning
  return msg;
};

const chatTurn = async (userText, image, modelId) => {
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
  if (image && !model.vision) { messages[messages.length - 1].content += "\n(The user attached a photo, but this model can't see images. Say so briefly.)"; image = null; }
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
  const done = changes.length ? `Done — ${changes.length} change${changes.length > 1 ? "s" : ""} made.` : "Done.";
  db.chat.push({ role: "assistant", content: done, model: model.label, at: new Date().toISOString() });
  await save();
  return { reply: done, model: model.label, changes };
};

// Chat turns are serialized. Each turn records its user message, calls the model,
// and writes the reply as one unit. Running two turns concurrently interleaves
// the transcript (user, user, reply, reply) and hands the model a history whose
// last message is someone else's question, which is what makes fast typing look
// like broken chat behavior.
let chatQueue = Promise.resolve();
const chat = (userText, image, modelId) => {
  const run = chatQueue.then(() => chatTurn(userText, image, modelId));
  chatQueue = run.then(() => {}, () => {});
  return run;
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
    body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US"><voice name="${SPEECH_VOICE}">${xmlEsc(text.slice(0, 3000))}</voice></speak>`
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
  "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:"
});
const json = (res, status, obj) => { res.writeHead(status, headers("application/json; charset=utf-8")); res.end(JSON.stringify(obj)); };
const readBody = (req, limit = 100_000) => new Promise((resolve, reject) => {
  let s = "", over = false;
  req.on("data", (c) => { if (over) return; s += c; if (s.length > limit) { over = true; s = ""; reject(Object.assign(new Error("File or message too large"), { status: 413 })); } });
  req.on("end", () => { if (over) return; try { resolve(s ? JSON.parse(s) : {}); } catch { reject(new Error("Invalid JSON")); } });
});


// ---- Virtual computer (Azure VM) control via the web app's managed identity ----
const VM_ID = process.env.VM_RESOURCE_ID || "";
const VM_HOST = process.env.VM_PUBLIC_HOST || "";
const VM_USER = process.env.VM_USERNAME || "mark";
const VM_MAX_HOURS = Number(process.env.VM_AUTO_STOP_HOURS || 4);
const VM_NIGHT_STOP_HOUR = Number(process.env.VM_NIGHT_STOP_HOUR_ET || 3); // 3 AM New York time
const ARM = (process.env.AZURE_ARM_ENDPOINT || "https://management.azure.com").replace(/\/+$/, ""); // override only for tests
let armToken = { value: "", exp: 0 };
async function getArmToken() {
  if (armToken.value && armToken.exp > Date.now() + 60_000) return armToken.value;
  const ep = process.env.IDENTITY_ENDPOINT, hdr = process.env.IDENTITY_HEADER;
  if (!ep || !hdr) throw new Error("Managed identity is not enabled on this app.");
  const r = await fetch(`${ep}?resource=${encodeURIComponent(ARM + "/")}&api-version=2019-08-01`, { headers: { "X-IDENTITY-HEADER": hdr } });
  if (!r.ok) throw new Error(`Identity token failed (${r.status})`);
  const j = await r.json();
  armToken = { value: j.access_token, exp: Number(j.expires_on) * 1000 };
  return armToken.value;
}
async function arm(method, suffix) {
  const r = await fetch(`${ARM}${VM_ID}${suffix}${suffix.includes("?") ? "&" : "?"}api-version=2024-07-01`, { method, headers: { Authorization: `Bearer ${await getArmToken()}`, "Content-Length": "0" } });
  if (!r.ok && r.status !== 202) { const t = await r.text(); throw new Error(`Azure ${r.status}: ${t.slice(0, 200)}`); }
  return r.status === 202 || r.status === 204 ? {} : r.json().catch(() => ({}));
}
async function vmStatus() {
  const iv = await arm("GET", "/instanceView");
  const power = (iv.statuses || []).find((s) => s.code?.startsWith("PowerState/"))?.code?.split("/")[1] || "unknown";
  if (power === "running" && !db.vm?.runningSince) { db.vm = { ...(db.vm || {}), runningSince: Date.now() }; await save(); }
  if (power !== "running" && db.vm?.runningSince) { db.vm.runningSince = null; await save(); }
  return { power, host: VM_HOST, user: VM_USER, runningSince: db.vm?.runningSince || null, autoStopHours: VM_MAX_HOURS, nightStopHourET: VM_NIGHT_STOP_HOUR };
}
async function vmAutoStop() {
  if (!VM_ID) return;
  try {
    const st = await vmStatus();
    if (st.power !== "running") return;
    const hourET = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false }).format(new Date())) % 24;
    const tooLong = st.runningSince && Date.now() - st.runningSince > VM_MAX_HOURS * 3600e3;
    if (tooLong || hourET === VM_NIGHT_STOP_HOUR) { await arm("POST", "/deallocate"); db.vm.runningSince = null; await save(); console.log("VM auto-stopped"); }
  } catch (e) { console.log("VM auto-stop check failed:", e.message); }
}
setInterval(vmAutoStop, 5 * 60 * 1000);

// ---- Agent: NEXUS drives the Windows VM through the nexus-agent service (vm/nexus-agent) ----
const AGENT_URL = (process.env.NEXUS_AGENT_URL || "").replace(/\/+$/, "");
const AGENT_SECRET = process.env.NEXUS_AGENT_SECRET || "";
const AGENT_FP = (process.env.NEXUS_AGENT_FINGERPRINT || "").replace(/[^a-fA-F0-9]/g, "").toLowerCase();
const AGENT_MAX_STEPS = Number(process.env.AGENT_MAX_STEPS || 25);
const AGENT_STEPS_LIMIT = Number(process.env.AGENT_STEPS_LIMIT || 100);
const AGENT_MAX_MS = Number(process.env.AGENT_MAX_MINUTES || 10) * 60_000;
const AGENT_IMG_W = Number(process.env.AGENT_IMAGE_WIDTH || 1280);
const AGENT_SETTLE_MS = Number(process.env.AGENT_SETTLE_MS ?? 700);
const AGENT_KEEP = Number(process.env.AGENT_KEEP_SESSIONS || 20);
const AGENT_HISTORY = 15; // past steps sent back to the model
const agentDir = path.join(dataDir, "agent");
const agentReady = () => Boolean(AGENT_URL && AGENT_SECRET);

// Every call is signed: Bearer v1.<ts>.<nonce>.<HMAC-SHA256(secret, "v1\n ts\n nonce\n METHOD\n path\n sha256(body)")>
const agentAuth = (method, target, body) => {
  const ts = String(Math.floor(Date.now() / 1000)), nonce = randomBytes(12).toString("hex");
  const msg = ["v1", ts, nonce, method, target, createHash("sha256").update(body).digest("hex")].join("\n");
  return `Bearer v1.${ts}.${nonce}.${createHmac("sha256", AGENT_SECRET).update(msg).digest("hex")}`;
};
// HTTPS with a self-signed certificate: connect, check its SHA-256 fingerprint, and only then send the request.
const agentTls = (host, port, timeout) => new Promise((resolve, reject) => {
  const s = tls.connect({ host, port, servername: net.isIP(host) ? undefined : host, rejectUnauthorized: !AGENT_FP });
  s.setTimeout(timeout, () => s.destroy(new Error("VM agent timed out")));
  s.once("error", reject);
  s.once("secureConnect", () => {
    const fp = (s.getPeerCertificate()?.fingerprint256 || "").replace(/:/g, "").toLowerCase();
    if (AGENT_FP && fp !== AGENT_FP) { s.destroy(); return reject(new Error("VM agent certificate doesn't match NEXUS_AGENT_FINGERPRINT")); }
    s.removeListener("error", reject); s.setTimeout(0); resolve(s);
  });
});
const agentCall = async (method, target, body = null, { timeout = 20_000, signal } = {}) => {
  if (!agentReady()) throw Object.assign(new Error("The PC agent isn't configured (NEXUS_AGENT_URL / NEXUS_AGENT_SECRET)."), { status: 501 });
  const u = new URL(AGENT_URL);
  const secure = u.protocol === "https:";
  const port = Number(u.port || (secure ? 443 : 80));
  const payload = body == null ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body));
  let socket;
  try { if (secure) socket = await agentTls(u.hostname, port, timeout); }
  catch (e) { throw Object.assign(new Error(`Can't reach the PC agent: ${e.message}`), { status: 502 }); }
  return new Promise((resolve, reject) => {
    const req = http.request({ host: u.hostname, port, method, path: target, ...(socket ? { createConnection: () => socket } : { agent: false }), // (agent overrides createConnection)
      headers: { Host: u.host, Authorization: agentAuth(method, target, payload), "Content-Type": "application/json", "Content-Length": payload.length } }, (r) => {
      const chunks = [];
      r.on("data", (c) => chunks.push(c));
      r.on("end", () => { clearTimeout(timer); resolve({ status: r.statusCode, headers: r.headers, body: Buffer.concat(chunks) }); });
      r.on("error", fail);
    });
    const timer = setTimeout(() => req.destroy(new Error("VM agent timed out")), timeout);
    function fail(e) { clearTimeout(timer); reject(Object.assign(new Error(signal?.aborted ? "Stopped" : `Can't reach the PC agent: ${e.message}`), { status: 502 })); }
    const onAbort = () => req.destroy(new Error("Stopped"));
    signal?.addEventListener("abort", onAbort, { once: true });
    req.on("close", () => signal?.removeEventListener("abort", onAbort));
    req.on("error", fail);
    req.end(payload);
  });
};
const agentJson = async (method, target, body, opts) => {
  const r = await agentCall(method, target, body, opts);
  let j; try { j = JSON.parse(r.body.toString() || "{}"); } catch { j = { error: `PC agent answered ${r.status}` }; }
  return { status: r.status, json: j };
};
const agentError = (r) => { try { return JSON.parse(r.body.toString()).error || `PC agent error ${r.status}`; } catch { return `PC agent error ${r.status}`; } };

const computerTools = [
  { type: "function", function: {
    name: "computer", description: "Do one mouse or keyboard action on the Windows computer. Coordinates are pixels in the current screen image, origin top-left.",
    parameters: { type: "object", properties: {
      action: { type: "string", enum: ["click", "double_click", "right_click", "move", "drag", "type", "key", "hotkey", "scroll", "wait"] },
      x: { type: "integer" }, y: { type: "integer" },
      x2: { type: "integer", description: "drag end x" }, y2: { type: "integer", description: "drag end y" },
      text: { type: "string", description: "text to type" },
      key: { type: "string", description: "one key: enter, esc, tab, backspace, delete, win, up, down, left, right, f5, pageup…" },
      keys: { type: "array", items: { type: "string" }, description: "hotkey, e.g. [\"ctrl\",\"l\"] or [\"alt\",\"f4\"]" },
      amount: { type: "integer", description: "scroll notches; positive scrolls down, negative up" },
      seconds: { type: "number", description: "wait time, up to 10" },
      button: { type: "string", enum: ["left", "right", "middle"] }
    }, required: ["action"] } } },
  { type: "function", function: {
    name: "finish", description: "The task is complete (or can't be done). Give the user a short summary.",
    parameters: { type: "object", properties: { summary: { type: "string" }, success: { type: "boolean" } }, required: ["summary"] } } },
  { type: "function", function: {
    name: "ask_user", description: "Pause and ask the user something you need (a choice, a password they must type, a confirmation).",
    parameters: { type: "object", properties: { question: { type: "string" } }, required: ["question"] } } }
];
const agentSystemPrompt = (space, vision, toolsOk = true) => `You are NEXUS Agent. You operate Mark's Windows 11 computer with tools to get done what he asks. Today is ${new Date().toISOString().slice(0, 10)}.
Each turn you get the current screen ${vision ? `as a ${space.w}x${space.h} screenshot (the red ring is the mouse pointer)` : `as a text summary of the windows and UI elements, with element centres in ${space.w}x${space.h} screen pixels`}.
Coordinates you send are in that same ${space.w}x${space.h} space, origin top-left.
Use the computer tool: usually one action per turn, or a short chain when sure (click a field, then type). After acting you get a fresh screen, so check the result before moving on.
Tips: the Windows key opens Start (type an app name, then Enter); ctrl+l focuses a browser's address bar; wait a second or two after opening apps or pages.
When the task is done, call finish with a one-line summary.${toolsOk ? "" : `
You have no tool-calling here: answer with exactly one JSON object in a \`\`\`json block, like {"action":"click","x":100,"y":200}, {"action":"type","text":"hi"}, {"action":"key","key":"enter"}, {"action":"finish","summary":"..."} or {"action":"ask_user","question":"..."}.`} If you need something only Mark can give (a choice, a password, a sign-in code), call ask_user. Never guess passwords or make purchases he didn't ask for.`;

const AGENT_FALLBACK = process.env.AGENT_FALLBACK_MODEL ?? "gemini";
const pickFallback = (current) => { const f = MODELS.find((m) => m.id === AGENT_FALLBACK); return f && f !== current && f.vision ? f : null; };
const live = new Map(); // session id -> { abort, listeners:Set<res> }
const agentRunning = () => [...live.keys()][0] || null;
const sessionMeta = ({ id, title, status, model, created_at, updated_at, steps }) =>
  ({ id, title, status, model, created_at, updated_at, steps: steps.filter((x) => x.kind === "step").length });
const shotUrl = (id, n) => `/api/agent/sessions/${id}/shots/${n}`;
const emit = (id, ev) => { for (const res of live.get(id)?.listeners || []) res.write(`data: ${JSON.stringify(ev)}\n\n`); };
const abortableSleep = (ms, signal) => new Promise((r) => { const t = setTimeout(r, ms); signal.addEventListener("abort", () => { clearTimeout(t); r(); }, { once: true }); });

const treeText = (t) => {
  const lines = [`Foreground window: ${t.foreground || "(none)"}`, `Open windows: ${(t.windows || []).join(" | ") || "(none)"}`, "UI elements (type \"name\" at x,y):"];
  for (const e of t.elements || []) lines.push(`${e.type} "${e.name}" at ${e.x},${e.y}`);
  if (t.truncated) lines.push("(more elements not shown)");
  return lines.join("\n").slice(0, 12_000);
};
// Models sometimes answer with a JSON action in text instead of a tool call.
const callsFromText = (content, n) => {
  const m = String(content || "").match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/) || String(content || "").match(/(\{[^{}]*"action"\s*:[^{}]*\})/);
  if (!m) return [];
  try {
    const a = JSON.parse(m[1]);
    if (!a.action) return [];
    const name = ["finish", "ask_user"].includes(a.action) ? a.action : "computer";
    return [{ id: `call_${n}_0`, function: { name, arguments: JSON.stringify(a) } }];
  } catch { return []; }
};
const agentMessages = (s, observation, space, model) => {
  const msgs = [{ role: "system", content: agentSystemPrompt(space, model.vision, model.tools !== false) }];
  const acted = s.steps.filter((x) => x.kind === "step" && x.calls?.length);
  const recent = new Set(acted.slice(-AGENT_HISTORY));
  for (const st of s.steps) {
    if (st.kind === "user") msgs.push({ role: "user", content: st.text });
    else if (recent.has(st) && model.tools === false) {
      msgs.push({ role: "assistant", content: st.calls.map((c) => "```json\n" + JSON.stringify(c.name === "computer" ? c.args : { action: c.name, ...c.args }) + "\n```").join("\n") });
      msgs.push({ role: "user", content: "Result: " + JSON.stringify(st.calls.map((c) => c.result)) });
    } else if (recent.has(st)) {
      msgs.push({ role: "assistant", content: st.thought || "", tool_calls: st.calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } })) });
      for (const c of st.calls) msgs.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(c.result) });
    } else if (["done", "waiting", "stopped", "limit", "error"].includes(st.kind)) msgs.push({ role: "assistant", content: `(${st.kind}) ${st.text}` });
  }
  msgs.push({ role: "user", content: observation });
  return msgs;
};
const toNorm = (args, space) => {
  const out = {};
  for (const [k, dim] of [["x", "w"], ["y", "h"], ["x2", "w"], ["y2", "h"]])
    if (args[k] !== undefined) { const v = Number(args[k]); if (!Number.isFinite(v)) throw new Error(`${k} must be a number`); out[k] = Math.min(Math.max(v / space[dim], 0), 1); }
  return out;
};
const describeAction = (a) => a.action + (a.x !== undefined ? ` (${a.x}, ${a.y})` : "") + (a.x2 !== undefined ? ` → (${a.x2}, ${a.y2})` : "")
  + (a.text ? ` "${String(a.text).slice(0, 60)}"` : "") + (a.key ? ` ${a.key}` : "") + (a.keys ? ` ${[].concat(a.keys).join("+")}` : "") + (a.amount ? ` ${a.amount}` : "");

const newSession = (title, model) => {
  db.agent ||= { sessions: [] };
  const s = { id: randomUUID(), title: clean(title, 120), status: "idle", model: model.label, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), steps: [] };
  db.agent.sessions.push(s);
  for (const old of db.agent.sessions.splice(0, Math.max(0, db.agent.sessions.length - AGENT_KEEP)))
    rm(path.join(agentDir, old.id), { recursive: true, force: true }).catch(() => {});
  return s;
};
const pushStep = (s, step) => { step.n = s.steps.length; step.at = new Date().toISOString(); s.steps.push(step); s.updated_at = step.at; return step; };

async function runAgent(s, model, maxSteps) {
  const ctl = live.get(s.id), signal = ctl.abort.signal;
  const started = Date.now();
  const finish = async (status, text) => {
    const st = pushStep(s, { kind: status, text });
    s.status = status; await save();
    emit(s.id, { type: "end", status, text, step: st, session: sessionMeta(s) });
  };
  s.status = "running"; s.model = model.label; await save();
  let count = 0, switched = false;
  const fallback = () => { const f = pickFallback(model); return !switched && f ? f : null; };
  const switchModel = async (why) => {
    const f = fallback(); switched = true;
    const st = pushStep(s, { kind: "note", text: `Switched to ${f.label}: ${why}` });
    model = f; s.model = f.label; await save();
    emit(s.id, { type: "note", step: st });
  };
  try {
    for (;;) {
      if (signal.aborted) return await finish("stopped", "Stopped.");
      if (count >= maxSteps) return await finish("limit", `Paused after ${maxSteps} steps. Say "continue" to keep going.`);
      if (Date.now() - started > AGENT_MAX_MS) return await finish("limit", `Paused after ${Math.round(AGENT_MAX_MS / 60000)} minutes. Say "continue" to keep going.`);
      count++;
      // 1. Look
      const shot = await agentCall("GET", `/screenshot?w=${AGENT_IMG_W}&q=60`, null, { signal });
      if (shot.status !== 200) throw new Error(agentError(shot));
      const n = s.steps.length;
      await mkdir(path.join(agentDir, s.id), { recursive: true });
      await writeFile(path.join(agentDir, s.id, `${n}.jpg`), shot.body);
      const img = { w: Number(shot.headers["x-image-width"]) || AGENT_IMG_W, h: Number(shot.headers["x-image-height"]) || 720 };
      const observe = async () => {
        if (model.vision) return { space: img, observation: [{ type: "text", text: `Current screen (${img.w}x${img.h}), step ${count} of at most ${maxSteps}.` },
          { type: "image_url", image_url: { url: `data:image/jpeg;base64,${shot.body.toString("base64")}` } }] };
        const space = { w: Number(shot.headers["x-screen-width"]) || img.w, h: Number(shot.headers["x-screen-height"]) || img.h };
        const t = await agentJson("GET", "/ui-tree", null, { signal, timeout: 15_000 }).catch((e) => ({ status: 502, json: { error: e.message } }));
        if (t.status !== 200 && fallback()) { await switchModel(`${model.label} can't see the screen (no accessibility info: ${t.json.error})`); return observe(); }
        return { space, observation: t.status === 200 ? `Current screen, step ${count} of at most ${maxSteps}:\n${treeText(t.json)}`
          : `Current screen: no accessibility info (${t.json.error}). Try keyboard actions (win, typing, enter, tab).` };
      };
      let { space, observation } = await observe();
      emit(s.id, { type: "observe", n, shot: shotUrl(s.id, n), space });
      // 2. Think (on a model error, switch once to the vision fallback, normally Gemini)
      let msg;
      for (;;) {
        try { msg = await callAzure(agentMessages(s, observation, space, model), model, computerTools, { signal, maxTokens: 800 }); break; }
        catch (e) {
          if (!signal.aborted && fallback()) { await switchModel(e.message.slice(0, 200)); ({ space, observation } = await observe()); continue; }
          pushStep(s, { kind: "step", shot: true, space, thought: "", calls: [], model: model.label }); throw e;
        }
      }
      const raw = msg.tool_calls?.length ? msg.tool_calls : callsFromText(msg.content, n);
      const step = { kind: "step", shot: true, space, thought: msg.content || "", calls: [], model: model.label };
      if (!raw.length) {
        pushStep(s, step);
        return await finish("done", msg.content || "Done.");
      }
      // 3. Act
      let end = null;
      for (const [i, tc] of raw.entries()) {
        let args = {};
        try { args = JSON.parse(tc.function?.arguments || "{}"); } catch { /* bad JSON from the model */ }
        const call = { id: tc.id || `call_${n}_${i}`, name: tc.function?.name || "computer", args, result: null };
        step.calls.push(call);
        if (end || signal.aborted || i >= 5) { call.result = { ok: false, error: "skipped" }; continue; }
        if (call.name === "finish") { call.result = { ok: true }; end = ["done", clean(args.summary, 1000) || "Done."]; continue; }
        if (call.name === "ask_user") { call.result = { ok: true, note: "waiting for the user" }; end = ["waiting", clean(args.question, 1000) || "What should I do next?"]; continue; }
        if (call.name !== "computer") { call.result = { ok: false, error: `unknown tool ${call.name}` }; continue; }
        try {
          call.norm = toNorm(args, space);
          const body = { ...args, type: args.action, space: "norm", ...call.norm };
          delete body.action;
          const r = await agentJson("POST", "/action", body, { signal, timeout: 30_000 });
          call.result = r.status === 200 ? { ok: true } : { ok: false, error: r.json.error || `agent error ${r.status}` };
        } catch (e) { call.result = { ok: false, error: e.message }; if (signal.aborted) break; }
      }
      pushStep(s, step); await save();
      emit(s.id, { type: "step", step });
      if (end) return await finish(...end);
      if (AGENT_SETTLE_MS) await abortableSleep(AGENT_SETTLE_MS, signal);
    }
  } catch (e) {
    if (signal.aborted) return await finish("stopped", "Stopped.");
    return await finish("error", e.message);
  } finally {
    const c = live.get(s.id);
    clearInterval(c?.ping);
    live.delete(s.id);
    for (const res of c?.listeners || []) res.end();
  }
}
const attach = (req, res, s) => {
  res.writeHead(200, { ...headers("text/event-stream; charset=utf-8"), "X-Accel-Buffering": "no", Connection: "keep-alive" });
  res.write(`data: ${JSON.stringify({ type: "session", session: sessionMeta(s) })}\n\n`);
  const c = live.get(s.id);
  if (!c) return res.end(`data: ${JSON.stringify({ type: "end", status: s.status, text: s.steps.at(-1)?.text || "", session: sessionMeta(s) })}\n\n`);
  c.listeners.add(res);
  req.on("close", () => c.listeners.delete(res));
};
const startRun = async (req, res) => {
  const { instruction, model: modelId, session_id, max_steps } = await readBody(req);
  const text = clean(instruction, 4000);
  if (!text) return json(res, 400, { error: "Instruction required" });
  if (!aiReady()) return json(res, 501, { error: "No AI model is configured." });
  if (!agentReady()) return json(res, 501, { error: "The PC agent isn't configured (NEXUS_AGENT_URL / NEXUS_AGENT_SECRET)." });
  if (agentRunning()) return json(res, 409, { error: "The agent is already working. Stop it first, or wait.", running: agentRunning() });
  const model = pickModel(modelId);
  db.agent ||= { sessions: [] };
  const sessions = db.agent.sessions;
  let s = session_id ? sessions.find((x) => x.id === session_id) : null;
  if (session_id && !s) return json(res, 404, { error: "Session not found" });
  if (!s && /^\s*(continue|keep going|go on|resume|carry on)\b/i.test(text)) s = sessions.at(-1);
  s ||= newSession(text, model);
  const userStep = pushStep(s, { kind: "user", text });
  const steps = Math.min(Math.max(Number(max_steps) || AGENT_MAX_STEPS, 1), AGENT_STEPS_LIMIT);
  live.set(s.id, { abort: new AbortController(), listeners: new Set(), ping: setInterval(() => emit(s.id, { type: "ping" }), 15_000) });
  attach(req, res, s);
  res.write(`data: ${JSON.stringify({ type: "user", step: userStep })}\n\n`);
  runAgent(s, model, steps).catch((e) => console.error("Agent run failed:", e.message));
};
const stopAgent = () => { let n = 0; for (const c of live.values()) { c.abort.abort(); n++; } return n; };
const agentStatus = async () => {
  const out = { configured: agentReady(), running: agentRunning(), maxSteps: AGENT_MAX_STEPS, vm: null, agent: null };
  if (VM_ID) out.vm = await vmStatus().then((v) => v.power).catch((e) => `unknown (${e.message})`);
  if (agentReady() && (!out.vm || out.vm === "running" || out.vm.startsWith("unknown")))
    out.agent = await agentJson("GET", "/health", null, { timeout: 5000 }).then((r) => (r.status === 200 ? r.json : { error: r.json.error })).catch((e) => ({ error: e.message }));
  return out;
};
async function agentRoute(req, res, p, url) {
  if (p === "/api/agent" && req.method === "GET") return json(res, 200, await agentStatus());
  if (p === "/api/agent/screenshot" && req.method === "GET") {
    const w = Math.min(Math.max(Number(url.searchParams.get("w")) || 960, 160), 1920);
    const q = Math.min(Math.max(Number(url.searchParams.get("q")) || 50, 10), 90);
    const r = await agentCall("GET", `/screenshot?w=${w}&q=${q}`, null, { timeout: 10_000 });
    if (r.status !== 200) return json(res, r.status === 401 ? 502 : r.status, { error: r.status === 401 ? "The PC agent rejected NEXUS's secret." : agentError(r) });
    res.writeHead(200, { ...headers("image/jpeg"), "Content-Length": r.body.length,
      "X-Screen-Width": r.headers["x-screen-width"] || "", "X-Screen-Height": r.headers["x-screen-height"] || "" });
    return res.end(r.body);
  }
  if (p === "/api/agent/action" && req.method === "POST") {
    const r = await agentJson("POST", "/action", await readBody(req, 20_000), { timeout: 30_000 });
    return json(res, r.status === 401 ? 502 : r.status, r.json);
  }
  if (p === "/api/agent/ui-tree" && req.method === "GET") { const r = await agentJson("GET", "/ui-tree", null, { timeout: 15_000 }); return json(res, r.status === 401 ? 502 : r.status, r.json); }
  if (p === "/api/agent/run" && req.method === "POST") return startRun(req, res);
  if (p === "/api/agent/stop" && req.method === "POST") return json(res, 200, { ok: true, stopped: stopAgent() });
  if (p === "/api/agent/stream" && req.method === "GET") {
    const s = db.agent?.sessions.find((x) => x.id === (url.searchParams.get("id") || agentRunning()));
    return s ? attach(req, res, s) : json(res, 404, { error: "No such session" });
  }
  const sessions = db.agent?.sessions || [];
  if (p === "/api/agent/sessions" && req.method === "GET") return json(res, 200, sessions.map(sessionMeta).reverse());
  const sm = p.match(/^\/api\/agent\/sessions\/([\w-]+)(?:\/shots\/(\d+))?$/);
  const s = sm && sessions.find((x) => x.id === sm[1]);
  if (sm && !s) return json(res, 404, { error: "Session not found" });
  if (sm && sm[2] && req.method === "GET") {
    const body = await readFile(path.join(agentDir, s.id, `${Number(sm[2])}.jpg`));
    res.writeHead(200, { ...headers("image/jpeg"), "Content-Length": body.length });
    return res.end(body);
  }
  if (sm && req.method === "GET") return json(res, 200, { ...sessionMeta(s), running: live.has(s.id),
    steps: s.steps.map((st) => (st.shot ? { ...st, shot: shotUrl(s.id, st.n) } : st)) });
  if (sm && req.method === "DELETE") {
    if (live.has(s.id)) return json(res, 409, { error: "Stop the run first." });
    db.agent.sessions = sessions.filter((x) => x !== s); await save();
    await rm(path.join(agentDir, s.id), { recursive: true, force: true });
    return json(res, 200, { ok: true });
  }
  return json(res, 404, { error: "Not found" });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  const p = url.pathname;
  try {
    if (p === "/api/health") return json(res, 200, { ok: true, app: "NEXUS CORE", ai: aiReady(), docs: Boolean(DI_ENDPOINT && DI_KEY), voice: Boolean(SPEECH_KEY && SPEECH_REGION), db: pgPool ? "postgres" : "file", auth: Boolean(ACCESS_KEY), vm: Boolean(VM_ID), agent: agentReady() });

    if (p === "/api/login" && req.method === "POST") {
      const ip = clientIp(req);
      if (rateLimited(ip)) return json(res, 429, { error: "Too many attempts. Try again later." });
      if (!ACCESS_KEY) return json(res, 500, { error: "NEXUS_ACCESS_KEY is not set on the server." });
      const { key } = await readBody(req);
      if (!safeEqual(key || "", ACCESS_KEY)) return json(res, 401, { error: "Wrong access key." });
      return json(res, 200, { token: sign({ sub: "owner", exp: Date.now() + SESSION_HOURS * 3600e3 }) });
    }

    if (p.startsWith("/api/")) {
      const token = (req.headers.authorization || "").replace(/^Bearer /, "");
      const session = evaluateTokenSession(verify(token));
      if (!session.valid) return json(res, 401, { error: session.reason === "SESSION_REVOKED" ? "Session revoked. Sign in again." : "Sign in required." });

      if (p === "/api/projects" && req.method === "GET") return json(res, 200, db.projects);
      if (p === "/api/tasks" && req.method === "GET") return json(res, 200, db.tasks);
      if (p === "/api/tasks" && req.method === "POST") { const t = addTask(await readBody(req)); await save(); return json(res, 201, t); }
      const m = p.match(/^\/api\/tasks\/([\w-]+)$/);
      if (m && req.method === "PATCH") { const t = updateTask(m[1], await readBody(req)); await save(); return json(res, 200, t); }
      if (m && req.method === "DELETE") {
        const gone = db.tasks.find((t) => t.id === m[1]);
        db.tasks = db.tasks.filter((t) => t.id !== m[1]);
        if (gone) recordAudit(db, { type: "task.deleted", target: { kind: "task", id: m[1] }, payload: { title: gone.title, projectId: gone.project_id } });
        await save();
        return json(res, 200, { ok: true });
      }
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
      if (p.startsWith("/api/vm")) {
        if (!VM_ID) return json(res, 501, { error: "Virtual computer not configured" });
        if (p === "/api/vm" && req.method === "GET") return json(res, 200, await vmStatus());
        if (p === "/api/vm/start" && req.method === "POST") { await arm("POST", "/start"); db.vm = { ...(db.vm || {}), runningSince: Date.now() }; recordAudit(db, { type: "vm.started", target: { kind: "vm", id: VM_ID } }); await save(); return json(res, 200, { ok: true }); }
        if (p === "/api/vm/stop" && req.method === "POST") { await arm("POST", "/deallocate"); db.vm = { ...(db.vm || {}), runningSince: null }; recordAudit(db, { type: "vm.stopped", target: { kind: "vm", id: VM_ID } }); await save(); return json(res, 200, { ok: true }); }
        if (p === "/api/vm/extend" && req.method === "POST") { db.vm = { ...(db.vm || {}), runningSince: Date.now() }; await save(); return json(res, 200, { ok: true }); }
        if (p === "/api/vm/rdp" && req.method === "GET") {
          const rdp = `full address:s:${VM_HOST}:3389\r\nusername:s:${VM_USER}\r\nprompt for credentials:i:1\r\nscreen mode id:i:2\r\nsmart sizing:i:1\r\naudiomode:i:0\r\n`;
          res.writeHead(200, { ...headers("application/x-rdp"), "Content-Disposition": 'attachment; filename="nexus-vm.rdp"' });
          return res.end(rdp);
        }
      }
      if (p === "/api/models" && req.method === "GET") return json(res, 200, MODELS.map(({ id, label, provider, vision }) => ({ id, label, provider, vision })));
      if (p === "/api/agent" || p.startsWith("/api/agent/")) return await agentRoute(req, res, p, url);
      if (p === "/api/integrations" && req.method === "GET") return json(res, 200, { summary: registrySummary(), integrations: integrationStates() });
      if (p === "/api/audit" && req.method === "GET") return json(res, 200, auditTrail(db, Number(url.searchParams.get("limit") || 100)));
      if (p === "/api/docs" && req.method === "GET") return json(res, 200, db.docs.map(docMeta));
      if (p === "/api/docs" && req.method === "POST") { const d = await addDoc(await readBody(req, 20_000_000)); await save(); return json(res, 201, docMeta(d)); }
      const dm = p.match(/^\/api\/docs\/([\w-]+)$/);
      if (dm && req.method === "DELETE") {
        const gone = db.docs.find((d) => d.id === dm[1]);
        db.docs = db.docs.filter((d) => d.id !== dm[1]);
        if (gone) recordAudit(db, { type: "document.deleted", target: { kind: "document", id: dm[1] }, payload: { name: gone.name } });
        await save();
        return json(res, 200, { ok: true });
      }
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
    if (e.code === "ENOENT" || e.code === "EISDIR") return json(res, 404, { error: "Not found" });
    if (res.headersSent) return res.end();
    return json(res, e.status || 400, { error: e.message });
  }
});

await load();
await Promise.all([discoverGemini(), discoverGitHub()]);
server.listen(port, host, () => console.log(`NEXUS CORE on http://${host}:${port} · AI ${aiReady() ? "connected" : "not configured"}`));
