const $ = (s) => document.querySelector(s);
let token = localStorage.getItem("nexus_token");
let projects = [], tasks = [];

const api = async (path, opts = {}) => {
  const r = await fetch(path, { ...opts, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
  if (r.status === 401 && path !== "/api/login") { logout(); throw new Error("Signed out"); }
  const body = await r.json().catch(() => ({ error: `Server error ${r.status}` }));
  if (!r.ok) throw new Error(body.error || "Request failed");
  return body;
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function logout() { localStorage.removeItem("nexus_token"); token = null; show("login"); }
function show(view) {
  ["login", "chat", "projects", "docs", "agent", "computer"].forEach((v) => $("#" + v).classList.toggle("hidden", v !== view));
  if (view === "agent") agentOpen(); else agentClose();
  $("#nav").classList.toggle("hidden", view === "login");
  document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("active", b.dataset.tab === view));
}

$("#login").addEventListener("submit", async (e) => {
  e.preventDefault(); $("#loginErr").textContent = "";
  try {
    const { token: t } = await api("/api/login", { method: "POST", body: JSON.stringify({ key: $("#key").value }) });
    token = t; localStorage.setItem("nexus_token", t); start();
  } catch (err) { $("#loginErr").textContent = err.message; }
});
const loadErr = (el) => (err) => { if (token) $(el).innerHTML = `<div class="card err">Couldn't load: ${esc(err.message)}</div>`; };
document.querySelectorAll("nav button").forEach((b) => b.addEventListener("click", () => { show(b.dataset.tab); if (b.dataset.tab === "projects") renderProjects().catch(loadErr("#projects")); if (b.dataset.tab === "docs") renderDocs().catch(loadErr("#docList")); if (b.dataset.tab === "computer") renderVm(); }));

function addMsg(role, text) {
  const d = document.createElement("div"); d.className = "msg " + role; d.textContent = text;
  $("#messages").appendChild(d); $("#messages").scrollTop = 1e9;
}
let pendingImage = null;
const readAsDataURL = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
const shrinkImage = (dataUrl) => new Promise((res, rej) => {
  const img = new Image(); img.onload = () => {
    const s = Math.min(1, 1280 / Math.max(img.width, img.height)); const c = document.createElement("canvas");
    c.width = img.width * s; c.height = img.height * s; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    res(c.toDataURL("image/jpeg", 0.85));
  }; img.onerror = () => rej(new Error("This photo format can't be opened here. Try a JPG or PNG.")); img.src = dataUrl;
});
async function uploadDoc(file, statusEl) {
  if (!file) throw new Error("Choose a file first.");
  if (file.size > 14 * 1024 * 1024) throw new Error("That file is over 14 MB. Split or compress it first.");
  statusEl.textContent = `Reading ${file.name}…`;
  const data = (await readAsDataURL(file)).split(",")[1];
  const d = await api("/api/docs", { method: "POST", body: JSON.stringify({ name: file.name, mime: file.type, data }) });
  statusEl.textContent = `Added ${d.title} (${d.chars.toLocaleString()} characters).`;
  return d;
}
$("#attachBtn").addEventListener("click", () => $("#fileInput").click());
$("#fileInput").addEventListener("change", async () => {
  const f = $("#fileInput").files[0]; $("#fileInput").value = ""; if (!f) return;
  const prev = $("#attachPreview"); prev.classList.remove("hidden");
  try {
    if (f.type.startsWith("image/")) { pendingImage = await shrinkImage(await readAsDataURL(f)); prev.textContent = `📷 Photo attached: ${f.name}`; }
    else { const d = await uploadDoc(f, prev); addMsg("change", `✓ Document added: ${d.title}`); setTimeout(() => prev.classList.add("hidden"), 3000); }
  } catch (err) { prev.textContent = "Error: " + err.message; }
});

// Voice: speech-to-text and read-aloud (built into Chrome on Android)
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
const listen = (btn, input, form) => () => {
  if (!SR) return alert("Voice input isn't supported in this browser. Use Chrome.");
  if (rec) { rec.stop(); return; }
  rec = new SR(); rec.lang = navigator.language || "en-US"; rec.interimResults = true;
  $(btn).classList.add("recording");
  rec.onresult = (e) => { $(input).value = Array.from(e.results).map((r) => r[0].transcript).join(""); };
  rec.onend = () => { $(btn).classList.remove("recording"); rec = null; if ($(input).value.trim()) $(form).requestSubmit(); };
  rec.start();
};
$("#micBtn").addEventListener("click", listen("#micBtn", "#chatInput", "#chatForm"));
$("#speakToggle").checked = localStorage.getItem("nexus_speak") === "1";
$("#speakToggle").addEventListener("change", () => localStorage.setItem("nexus_speak", $("#speakToggle").checked ? "1" : "0"));
let neuralVoice = false, player = null;
const speak = async (text) => {
  if (!$("#speakToggle").checked || !text) return;
  if (neuralVoice) {
    try {
      const r = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ text }) });
      if (r.ok) { player?.pause(); player = new Audio(URL.createObjectURL(await r.blob())); return player.play(); }
    } catch { /* fall back */ }
  }
  if ("speechSynthesis" in window) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text)); }
};

let sending = false;
$("#chatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (sending) return; // one turn at a time: a second send would land out of order
  const text = $("#chatInput").value.trim(); const image = pendingImage;
  if (!text && !image) return;
  sending = true;
  $("#chatInput").value = ""; pendingImage = null; $("#attachPreview").classList.add("hidden");
  addMsg("user", text || "(photo)");
  if (image) { const im = document.createElement("img"); im.src = image; $("#messages").lastChild.appendChild(im); }
  const thinking = document.createElement("div"); thinking.className = "msg assistant"; thinking.textContent = "…"; $("#messages").appendChild(thinking);
  try {
    const { reply, changes } = await api("/api/chat", { method: "POST", body: JSON.stringify({ message: text, image, model: $("#modelPick").value }) });
    thinking.remove();
    (changes || []).forEach((c) => { const d = document.createElement("div"); d.className = "change"; d.textContent = `✓ ${c.action === "add_task" ? "Added" : "Updated"}: ${c.task.title}`; $("#messages").appendChild(d); });
    addMsg("assistant", reply); speak(reply);
  } catch (err) { thinking.textContent = "Error: " + err.message; }
  finally { sending = false; }
});

async function renderProjects() {
  [projects, tasks] = await Promise.all([api("/api/projects"), api("/api/tasks")]);
  $("#projects").innerHTML = projects.map((p) => {
    const ts = tasks.filter((t) => t.project_id === p.id);
    return `<div class="card"><h2>${esc(p.name)}</h2><div class="muted">${esc(p.area)} · ${esc(p.status)} · ${ts.filter((t) => t.status !== "done").length} open</div>
      ${ts.map((t) => `<div class="task ${t.status === "done" ? "done" : ""}"><input type="checkbox" data-id="${t.id}" ${t.status === "done" ? "checked" : ""}>
        <span>${esc(t.title)}${t.due ? ` <span class="muted">· ${esc(t.due)}</span>` : ""}</span><span class="pill ${t.priority === "high" ? "high" : ""}">${esc(t.priority)}</span></div>`).join("")}
      <form class="row" data-project="${p.id}"><input placeholder="New task" required><button class="btn">Add</button></form></div>`;
  }).join("");
  document.querySelectorAll("#projects input[type=checkbox]").forEach((c) => c.addEventListener("change", async () => {
    await api(`/api/tasks/${c.dataset.id}`, { method: "PATCH", body: JSON.stringify({ status: c.checked ? "done" : "todo" }) }); renderProjects();
  }));
  document.querySelectorAll("#projects form").forEach((f) => f.addEventListener("submit", async (e) => {
    e.preventDefault(); await api("/api/tasks", { method: "POST", body: JSON.stringify({ project_id: f.dataset.project, title: f.querySelector("input").value }) }); renderProjects();
  }));
}

async function renderDocs() {
  const docs = await api("/api/docs");
  $("#docList").innerHTML = docs.map((d) => `<div class="card"><h2>${esc(d.title)}</h2><div class="muted">${d.chars.toLocaleString()} characters · ${esc(d.created_at.slice(0, 10))}</div>
    <button class="btn" data-del="${d.id}" style="margin-top:8px">Remove</button></div>`).join("") || '<div class="muted">No documents yet.</div>';
  document.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => { await api(`/api/docs/${b.dataset.del}`, { method: "DELETE" }); renderDocs(); }));
}
$("#docForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try { await uploadDoc($("#docFile").files[0], $("#docStatus")); $("#docFile").value = ""; renderDocs(); }
  catch (err) { $("#docStatus").textContent = "Error: " + err.message; }
});

// Virtual computer
let vmTimer = null;
async function renderVm() {
  clearTimeout(vmTimer);
  try {
    const v = await api("/api/vm");
    const label = { running: "🟢 Running", deallocated: "⚪ Off", stopped: "⚪ Off", starting: "🟡 Starting…", deallocating: "🟡 Turning off…", stopping: "🟡 Turning off…" }[v.power] || v.power;
    let extra = "";
    if (v.power === "running" && v.runningSince) {
      const left = Math.max(0, v.autoStopHours * 60 - Math.round((Date.now() - v.runningSince) / 60000));
      extra = ` · auto-off in ${Math.floor(left / 60)}h ${left % 60}m`;
    }
    $("#vmState").textContent = label + extra;
    $("#vmHost").value = v.host; $("#vmUser").textContent = v.user;
    if (["starting", "deallocating", "stopping"].includes(v.power)) vmTimer = setTimeout(renderVm, 8000);
  } catch (err) { $("#vmState").textContent = err.message; }
}
const vmAction = (path, msg) => async () => {
  $("#vmMsg").textContent = msg;
  try { await api(path, { method: "POST" }); $("#vmMsg").textContent = msg.replace("…", " — requested."); setTimeout(renderVm, 3000); }
  catch (err) { $("#vmMsg").textContent = "Error: " + err.message; }
};
$("#vmStart").addEventListener("click", vmAction("/api/vm/start", "Starting…"));
$("#vmStop").addEventListener("click", vmAction("/api/vm/stop", "Turning off…"));
$("#vmExtend").addEventListener("click", vmAction("/api/vm/extend", "Resetting the auto-off timer…"));
$("#vmRefresh").addEventListener("click", renderVm);
$("#vmCopy").addEventListener("click", () => navigator.clipboard?.writeText($("#vmHost").value).then(() => ($("#vmMsg").textContent = "Address copied.")));
$("#vmRdp").addEventListener("click", async () => {
  const r = await fetch("/api/vm/rdp", { headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
  if (!r?.ok) { $("#vmMsg").textContent = "Error: " + ((await r?.json().catch(() => null))?.error || "couldn't get the .rdp file"); return; }
  const url = URL.createObjectURL(await r.blob()); const a = document.createElement("a"); a.href = url; a.download = "nexus-vm.rdp"; a.click();
});


// ---- Agent: NEXUS drives the PC; live screen, manual tap-to-click, step log, history replay ----
const A = { open: false, mode: "ai", sessionId: localStorage.getItem("nexus_agent_session") || null, running: false,
  reader: null, pollOn: false, pollUrl: null, fails: 0, replay: null, replayTimer: null, lastShot: 0 };
const authFetch = (path, opts = {}) => fetch(path, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
const blobUrl = async (path) => {
  const r = await authFetch(path);
  if (r.status === 401) { logout(); throw new Error("Signed out"); }
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Error ${r.status}`);
  return URL.createObjectURL(await r.blob());
};
const setScreen = (url) => { const img = $("#agentScreen"); const old = img.dataset.blob; img.src = url; img.dataset.blob = url; if (old) setTimeout(() => URL.revokeObjectURL(old), 1000); };
const setLabel = (t) => { $("#screenLabel").textContent = t; };
const clearDots = () => document.querySelectorAll("#screenWrap .dot").forEach((d) => d.remove());
const addDot = (nx, ny) => { const d = document.createElement("div"); d.className = "dot"; d.style.left = nx * 100 + "%"; d.style.top = ny * 100 + "%"; $("#screenWrap").appendChild(d); };

async function pollLoop() {
  if (A.pollOn) return; A.pollOn = true;
  while (A.open && token) {
    if (document.hidden || A.replay) { await sleep(500); continue; }
    const t0 = Date.now();
    try {
      setScreen(await blobUrl(`/api/agent/screenshot?w=${Math.min(1280, Math.round(innerWidth * (devicePixelRatio || 1)))}&q=50`));
      A.fails = 0; A.lastShot = Date.now();
      setLabel(A.running ? "● Live · NEXUS is working" : A.mode === "manual" ? "● Live · Manual" : "● Live");
      $("#agentVm").classList.add("hidden");
    } catch (err) {
      A.fails++;
      setLabel("Screen unavailable: " + err.message);
      if (A.fails === 1 || A.fails % 10 === 0) checkAgentVm();
      await sleep(Math.min(8000, 1000 * A.fails));
    }
    await sleep(Math.max(0, 650 - (Date.now() - t0))); // ~1–1.5 fps
  }
  A.pollOn = false;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function checkAgentVm() {
  try {
    const st = await api("/api/agent");
    if (st.running && !A.reader) follow(st.running);
    const off = st.vm && !["running", "starting"].includes(st.vm) && !st.vm.startsWith("unknown");
    $("#agentVm").classList.toggle("hidden", !off && st.configured);
    if (!st.configured) { $("#agentVm").querySelector("h2").textContent = "PC agent not set up"; $("#agentVmState").textContent = "Set NEXUS_AGENT_URL and NEXUS_AGENT_SECRET on the server, and install the agent on the PC."; $("#agentVmStart").classList.toggle("hidden", !off); }
    else if (off) { $("#agentVm").querySelector("h2").textContent = "The PC is off"; $("#agentVmState").textContent = `PC is ${st.vm}. Start it to let NEXUS use it (sign in once with Remote Desktop if the agent doesn't start by itself).`; $("#agentVmStart").classList.remove("hidden"); }
    else if (st.agent?.error) { setLabel(st.vm === "starting" ? "PC is starting…" : "PC agent not answering: " + st.agent.error); }
  } catch (err) { setLabel(err.message); }
}
$("#agentVmStart").addEventListener("click", async () => {
  $("#agentVmMsg").textContent = "Starting…";
  try { await api("/api/vm/start", { method: "POST" }); $("#agentVmMsg").textContent = "Start requested. The screen appears here in a minute or two."; }
  catch (err) { $("#agentVmMsg").textContent = "Error: " + err.message; }
});

function agentOpen() {
  if (A.open) return; A.open = true;
  checkAgentVm(); pollLoop();
  if (A.sessionId && !$("#agentLog").children.length) loadSession(A.sessionId, false).catch(() => setSession(null));
}
function agentClose() { A.open = false; stopReplay(); }
document.addEventListener("visibilitychange", () => { if (!document.hidden && A.open) checkAgentVm(); });

function setSession(id, title) {
  A.sessionId = id;
  if (id) localStorage.setItem("nexus_agent_session", id); else localStorage.removeItem("nexus_agent_session");
  $("#agentSession").textContent = id ? `Session: ${title || ""} — a new message continues it. Tap New to start fresh.` : "";
}
function logStep(st) {
  const d = document.createElement("div");
  if (st.kind === "user") { d.className = "step user"; d.textContent = st.text; }
  else if (st.kind === "step") {
    d.className = "step"; d.dataset.n = st.n;
    const acts = (st.calls || []).map((c) => (c.name === "computer" ? describeAct(c.args) : c.name === "finish" ? "✓ finish" : c.name === "ask_user" ? "? ask" : c.name)
      + (c.result && !c.result.ok ? ` ✗ ${c.result.error}` : "")).join(" · ");
    d.innerHTML = `<b>${esc(acts || "looked")}</b>${st.thought ? `<span class="muted">${esc(st.thought.slice(0, 300))}</span>` : ""}`;
    if ((st.calls || []).some((c) => c.result && !c.result.ok && c.result.error !== "skipped")) d.classList.add("bad");
  } else {
    d.className = "step " + (["done", "waiting"].includes(st.kind) ? "end" : ["error", "stopped", "interrupted"].includes(st.kind) ? "bad" : "");
    d.textContent = ({ done: "✓ ", waiting: "❓ ", stopped: "■ ", limit: "⏸ ", error: "⚠ " }[st.kind] || "") + (st.text || st.kind);
  }
  $("#agentLog").appendChild(d); d.scrollIntoView({ block: "nearest" });
  return d;
}
const describeAct = (a = {}) => `${a.action || "?"}${a.x !== undefined ? ` (${a.x}, ${a.y})` : ""}${a.x2 !== undefined ? ` → (${a.x2}, ${a.y2})` : ""}`
  + `${a.text ? ` “${String(a.text).slice(0, 40)}”` : ""}${a.key ? " " + a.key : ""}${a.keys ? " " + [].concat(a.keys).join("+") : ""}${a.amount ? " " + a.amount : ""}`;
const setRunning = (on) => { A.running = on; $("#agentInput").placeholder = on ? "Working… (Stop to interrupt)" : A.sessionId ? "Follow-up, or say “continue”…" : "Tell NEXUS what to do on the PC…"; };

async function readStream(r) {
  const reader = r.body.getReader(); A.reader = reader;
  const dec = new TextDecoder(); let buf = "";
  setRunning(true);
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        const line = chunk.split("\n").find((l) => l.startsWith("data: ")); if (!line) continue;
        const ev = JSON.parse(line.slice(6));
        if (ev.type === "session") setSession(ev.session.id, ev.session.title);
        else if (ev.type === "user" || ev.type === "note") logStep(ev.step);
        else if (ev.type === "observe") { setLabel(`● Live · step ${ev.n}`); }
        else if (ev.type === "step") { logStep(ev.step); if (!A.replay) { clearDots(); ev.step.calls.forEach((c) => c.norm?.x !== undefined && addDot(c.norm.x, c.norm.y)); setTimeout(clearDots, 1500); } }
        else if (ev.type === "end") { if (ev.step) logStep(ev.step); if (ev.status === "done" || ev.status === "waiting") speak(ev.text); }
      }
    }
  } catch { /* stream closed */ }
  finally { A.reader = null; setRunning(false); }
}
async function follow(id) {
  const r = await authFetch(`/api/agent/stream?id=${encodeURIComponent(id)}`);
  if (r.ok) { if (id !== A.sessionId) await loadSession(id, false); readStream(r); }
}
async function runAgent(text) {
  stopReplay();
  const r = await authFetch("/api/agent/run", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ instruction: text, model: $("#agentModel").value, session_id: A.sessionId || undefined }) });
  if (r.status === 401) return logout();
  if (!r.ok) { const e = await r.json().catch(() => ({ error: `Server error ${r.status}` })); logStep({ kind: "error", text: e.error }); if (r.status === 404) setSession(null); return; }
  await readStream(r);
}
const stopAgent = async () => { try { await api("/api/agent/stop", { method: "POST" }); } catch (err) { logStep({ kind: "error", text: err.message }); } };
$("#agentStop").addEventListener("click", stopAgent);

const manualAction = async (body) => {
  try { await api("/api/agent/action", { method: "POST", body: JSON.stringify(body) }); }
  catch (err) { setLabel("Action failed: " + err.message); }
};
$("#agentForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("#agentInput").value.trim(); if (!text) return;
  $("#agentInput").value = "";
  if (/^(stop|halt|cancel)[.!]?$/i.test(text)) return stopAgent();
  if (A.mode === "manual") { logStep({ kind: "user", text: `⌨ ${text}` }); return manualAction({ type: "type", text }); }
  if (A.running) return logStep({ kind: "error", text: "NEXUS is still working — tap Stop first." });
  runAgent(text);
});
$("#agentMic").addEventListener("click", listen("#agentMic", "#agentInput", "#agentForm"));
$("#agentMode").addEventListener("click", () => {
  A.mode = A.mode === "ai" ? "manual" : "ai";
  $("#agentMode").textContent = A.mode === "ai" ? "Mode: AI" : "Mode: Manual";
  $("#agentMode").classList.toggle("on", A.mode === "manual");
  $("#screenWrap").classList.toggle("manual", A.mode === "manual");
  $("#manualKeys").classList.toggle("hidden", A.mode !== "manual");
  $("#agentInput").placeholder = A.mode === "manual" ? "Type on the PC, Enter sends…" : "Tell NEXUS what to do on the PC…";
});
document.querySelectorAll("#manualKeys [data-key]").forEach((b) => b.addEventListener("click", () => manualAction({ type: "key", key: b.dataset.key })));
document.querySelectorAll("#manualKeys [data-scroll]").forEach((b) => b.addEventListener("click", () => manualAction({ type: "scroll", amount: Number(b.dataset.scroll) })));
// Tap = click, long press = right-click, double tap = double-click (manual mode only)
let press = null, lastTap = 0;
const normAt = (e) => { const r = $("#agentScreen").getBoundingClientRect(); return { x: Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1), y: Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1) }; };
$("#agentScreen").addEventListener("pointerdown", (e) => { if (A.mode !== "manual" || A.replay) return; press = { ...normAt(e), t: Date.now() }; });
$("#agentScreen").addEventListener("pointerup", (e) => {
  if (!press) return; const p = press; press = null;
  const long = Date.now() - p.t > 550, now = Date.now(), dbl = now - lastTap < 350; lastTap = now;
  clearDots(); addDot(p.x, p.y); setTimeout(clearDots, 800);
  manualAction({ type: long ? "right_click" : dbl ? "double_click" : "click", x: p.x, y: p.y, space: "norm" });
});
$("#agentScreen").addEventListener("contextmenu", (e) => e.preventDefault());

$("#agentNew").addEventListener("click", () => { if (A.running) return; stopReplay(); setSession(null); $("#agentLog").innerHTML = ""; $("#agentHistory").classList.add("hidden"); $("#agentInput").focus(); setRunning(false); });
$("#agentHistBtn").addEventListener("click", async () => {
  const box = $("#agentHistory");
  if (!box.classList.contains("hidden")) return box.classList.add("hidden");
  try {
    const list = await api("/api/agent/sessions");
    box.innerHTML = "<h2>History</h2>" + (list.map((s) => `<div class="hist"><span>${esc(s.title)}<br><span class="muted">${esc(s.created_at.slice(0, 16).replace("T", " "))} · ${s.steps} steps · ${esc(s.status)} · ${esc(s.model || "")}</span></span>
      <button class="btn" data-open="${s.id}">Replay</button><button class="btn" data-drop="${s.id}">✕</button></div>`).join("") || '<div class="muted">No runs yet.</div>');
    box.classList.remove("hidden");
    box.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", async () => { box.classList.add("hidden"); await loadSession(b.dataset.open, true); }));
    box.querySelectorAll("[data-drop]").forEach((b) => b.addEventListener("click", async () => { try { await api(`/api/agent/sessions/${b.dataset.drop}`, { method: "DELETE" }); if (A.sessionId === b.dataset.drop) { setSession(null); $("#agentLog").innerHTML = ""; } b.closest(".hist").remove(); } catch (err) { alert(err.message); } }));
  } catch (err) { box.innerHTML = `<div class="err">${esc(err.message)}</div>`; box.classList.remove("hidden"); }
});
async function loadSession(id, replay) {
  const s = await api(`/api/agent/sessions/${id}`);
  setSession(s.id, s.title);
  $("#agentLog").innerHTML = "";
  s.steps.forEach((st) => logStep(st));
  if (s.running && !A.reader) follow(s.id);
  const frames = s.steps.filter((st) => st.kind === "step" && st.shot);
  $("#agentLog").querySelectorAll(".step[data-n]").forEach((el) => el.addEventListener("click", () => startReplay(frames, frames.findIndex((f) => f.n === Number(el.dataset.n)))));
  if (replay && frames.length) startReplay(frames, 0);
}
async function showFrame() {
  const R = A.replay; if (!R) return;
  const f = R.frames[R.i];
  $("#replayPos").textContent = `Step ${R.i + 1} of ${R.frames.length}`;
  setLabel(`Replay · step ${R.i + 1}: ${(f.calls || []).map((c) => (c.name === "computer" ? describeAct(c.args) : c.name)).join(" · ") || "looked"}`);
  document.querySelectorAll("#agentLog .step[data-n]").forEach((el) => el.style.outline = Number(el.dataset.n) === f.n ? "2px solid #4a7bd0" : "");
  try { setScreen(await blobUrl(f.shot)); } catch (err) { setLabel("Replay: " + err.message); }
  clearDots(); (f.calls || []).forEach((c) => c.norm?.x !== undefined && addDot(c.norm.x, c.norm.y));
}
function startReplay(frames, i) { if (i < 0) return; A.replay = { frames, i: Math.max(0, i) }; $("#replayBar").classList.remove("hidden"); showFrame(); }
function stopReplay() { clearInterval(A.replayTimer); A.replayTimer = null; A.replay = null; $("#replayBar").classList.add("hidden"); $("#replayPlay").textContent = "▶ Play"; clearDots(); document.querySelectorAll("#agentLog .step[data-n]").forEach((el) => el.style.outline = ""); }
$("#replayPrev").addEventListener("click", () => { if (A.replay && A.replay.i > 0) { A.replay.i--; showFrame(); } });
$("#replayNext").addEventListener("click", () => { if (A.replay && A.replay.i < A.replay.frames.length - 1) { A.replay.i++; showFrame(); } });
$("#replayLive").addEventListener("click", stopReplay);
$("#replayPlay").addEventListener("click", () => {
  if (A.replayTimer) { clearInterval(A.replayTimer); A.replayTimer = null; $("#replayPlay").textContent = "▶ Play"; return; }
  $("#replayPlay").textContent = "❚❚ Pause";
  A.replayTimer = setInterval(() => { if (!A.replay || A.replay.i >= A.replay.frames.length - 1) { clearInterval(A.replayTimer); A.replayTimer = null; $("#replayPlay").textContent = "▶ Play"; return; } A.replay.i++; showFrame(); }, 1200);
});

async function start() {
  const h = await fetch("/api/health").then((r) => r.json()).catch(() => null);
  neuralVoice = Boolean(h?.voice);
  $("#status").textContent = h ? `Online · AI ${h.ai ? "on" : "off"} · Docs ${h.docs ? "on" : "off"}` : "Offline";
  if (!token) return show("login");
  try {
    const models = await api("/api/models");
    const opts = models.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}${m.provider && !m.label.includes(m.provider.split(" ").pop()) ? ` · ${esc(m.provider)}` : ""}${m.vision === false ? " (text)" : ""}</option>`).join("");
    for (const [sel, keyName] of [["#modelPick", "nexus_model"], ["#agentModel", "nexus_agent_model"]]) {
      $(sel).innerHTML = opts || '<option value="">No model configured</option>';
      const saved = localStorage.getItem(keyName);
      $(sel).value = models.some((m) => m.id === saved) ? saved : models[0]?.id || ""; // first = Azure OpenAI when set
      $(sel).onchange = () => localStorage.setItem(keyName, $(sel).value);
    }
    const history = await api("/api/chat");
    $("#messages").innerHTML = "";
    if (!history.length) addMsg("assistant", "NEXUS online. Ask me about your projects, or say something like “plan the first week of BREAK THE BARRIER.”");
    history.forEach((m) => addMsg(m.role, m.content));
    show("chat");
  } catch (err) {
    if (!token) return; // 401 already sent us to the login screen
    show("chat");
    if (!$("#messages").children.length) addMsg("assistant", "NEXUS can't reach the server right now (" + err.message + "). Check your connection and reopen the app.");
  }
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
start();
