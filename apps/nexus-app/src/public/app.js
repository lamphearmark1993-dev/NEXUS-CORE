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
  ["login", "chat", "projects", "docs", "computer"].forEach((v) => $("#" + v).classList.toggle("hidden", v !== view));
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
$("#micBtn").addEventListener("click", () => {
  if (!SR) return alert("Voice input isn't supported in this browser. Use Chrome.");
  if (rec) { rec.stop(); return; }
  rec = new SR(); rec.lang = navigator.language || "en-US"; rec.interimResults = true;
  $("#micBtn").classList.add("recording");
  rec.onresult = (e) => { $("#chatInput").value = Array.from(e.results).map((r) => r[0].transcript).join(""); };
  rec.onend = () => { $("#micBtn").classList.remove("recording"); rec = null; if ($("#chatInput").value.trim()) $("#chatForm").requestSubmit(); };
  rec.start();
});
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

$("#chatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("#chatInput").value.trim(); const image = pendingImage;
  if (!text && !image) return;
  $("#chatInput").value = ""; pendingImage = null; $("#attachPreview").classList.add("hidden");
  addMsg("user", text || "(photo)");
  if (image) { const im = document.createElement("img"); im.src = image; $("#messages").lastChild.appendChild(im); }
  const thinking = document.createElement("div"); thinking.className = "msg assistant"; thinking.textContent = "…"; $("#messages").appendChild(thinking);
  try {
    const { reply, changes } = await api("/api/chat", { method: "POST", body: JSON.stringify({ message: text, image, model: $("#modelPick").value }) });
    thinking.remove();
    changes.forEach((c) => { const d = document.createElement("div"); d.className = "change"; d.textContent = `✓ ${c.action === "add_task" ? "Added" : "Updated"}: ${c.task.title}`; $("#messages").appendChild(d); });
    addMsg("assistant", reply); speak(reply);
  } catch (err) { thinking.textContent = "Error: " + err.message; }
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

async function start() {
  const h = await fetch("/api/health").then((r) => r.json()).catch(() => null);
  neuralVoice = Boolean(h?.voice);
  $("#status").textContent = h ? `Online · AI ${h.ai ? "on" : "off"} · Docs ${h.docs ? "on" : "off"}` : "Offline";
  if (!token) return show("login");
  try {
    const models = await api("/api/models");
    $("#modelPick").innerHTML = models.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join("");
    $("#modelPick").value = localStorage.getItem("nexus_model") || models[0]?.id || "";
    $("#modelPick").onchange = () => localStorage.setItem("nexus_model", $("#modelPick").value);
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
