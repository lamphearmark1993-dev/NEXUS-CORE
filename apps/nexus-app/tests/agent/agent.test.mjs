// End-to-end tests for the Agent: fake VM agent (agent.py, fake backend) + mock model + NEXUS server.
// Run: node --test tests/agent/   (needs python3 with pillow; cryptography for the TLS test)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startFakeAgent, startServer, startMockModel, run, agentActions, killAll, sleep, AGENT_SECRET } from "./all.mjs";
import { signHeader } from "./sign.mjs";

let agent, model, srv, mp;
before(async () => {
  agent = await startFakeAgent();
  model = await startMockModel();
  mp = `http://127.0.0.1:${model.port}`;
  srv = await startServer({
    AZURE_OPENAI_API_KEY: "dummy", AZURE_OPENAI_DEPLOYMENT: "gpt-41-mini", AI_CHAT_URL: `${mp}/azure/chat/completions`,
    AZURE_DEEPSEEK_ENDPOINT: `${mp}/models`, AZURE_DEEPSEEK_KEY: "dummy-ds", AZURE_DEEPSEEK_DEPLOYMENT: "DeepSeek-V3-0324",
    GEMINI_API_KEY: "dummy-gem", GEMINI_BASE_URL: `${mp}/gemini/v1beta/openai`,
    GITHUB_MODELS_TOKEN: "dummy-gh", GITHUB_MODELS_ENDPOINT: `${mp}/github/inference`, GITHUB_MODELS_MODEL: "openai/gpt-4.1,broken/model",
    NEXUS_AGENT_URL: agent.url, NEXUS_AGENT_SECRET: AGENT_SECRET
  });
});
after(() => { model.srv.close(); killAll(); });
const logSince = (n) => model.log.slice(n);

test("agent rejects unsigned, wrongly signed, stale and replayed requests", async () => {
  const get = (h) => fetch(`${agent.url}/health`, h ? { headers: { Authorization: h } } : {}).then((r) => r.status);
  assert.equal(await get(null), 401);
  assert.equal(await get("Bearer " + AGENT_SECRET), 401);
  assert.equal(await get(signHeader("GET", "/health", "", "wrong-secret-wrong-secret-xx")), 401);
  assert.equal(await get(signHeader("GET", "/health", "", AGENT_SECRET, Math.floor(Date.now() / 1000) - 3600)), 401);
  assert.equal(await get(signHeader("GET", "/screenshot", "")), 401, "signature bound to path");
  const h = signHeader("GET", "/health");
  assert.equal(await get(h), 200);
  assert.equal(await get(h), 401, "nonce replay");
  const body = JSON.stringify({ type: "click", x: 1, y: 1 });
  const r = await fetch(`${agent.url}/action`, { method: "POST", body: JSON.stringify({ type: "click", x: 999, y: 1 }), headers: { Authorization: signHeader("POST", "/action", body) } });
  assert.equal(r.status, 401, "signature bound to body");
});

test("NEXUS API rejects bad tokens on every agent route", async () => {
  for (const [m, p] of [["GET", "/api/agent"], ["GET", "/api/agent/screenshot"], ["POST", "/api/agent/action"], ["POST", "/api/agent/run"], ["POST", "/api/agent/stop"], ["GET", "/api/agent/sessions"], ["GET", "/api/models"]]) {
    for (const h of [{}, { Authorization: "Bearer Zm9v.YmFy" }, { Authorization: "Bearer @@@.###" }]) {
      const r = await fetch(srv.base + p, { method: m, headers: h, body: m === "POST" ? "{}" : undefined });
      assert.equal(r.status, 401, `${m} ${p} ${JSON.stringify(h)}`);
    }
  }
});

test("provider picker lists every configured provider, default first", async () => {
  const { body } = await srv.api("/api/models");
  assert.deepEqual(body.map((m) => m.id), ["default", "deepseek", "gemini", "github:openai/gpt-4.1", "github:broken/model",
    "github:deepseek/DeepSeek-V3-0324", "github:deepseek/DeepSeek-R1"], "DeepSeek models come from the GitHub catalog, phi-4 filtered out");
  assert.deepEqual(body.map((m) => m.provider), ["Azure OpenAI", "Azure DeepSeek", "Google Gemini", "GitHub Models", "GitHub Models", "GitHub Models", "GitHub Models"]);
  assert.deepEqual(body.map((m) => m.vision), [true, false, true, true, true, false, false], "vision flags from the catalog");
  assert.ok(model.log.some((c) => c.catalog && c.auth === "bearer"), "catalog fetched with the token");
  assert.ok(body.find((m) => m.id === "gemini").label.includes("gemini-3.0-flash"), "newest stable flash picked from /models");
  assert.ok(!JSON.stringify(body).includes("dummy"), "keys never exposed");
});

test("chat tab uses the picked provider", async () => {
  const n = model.log.length;
  for (const id of ["default", "gemini", "github:openai/gpt-4.1", "deepseek"]) {
    const r = await srv.api("/api/chat", { method: "POST", body: JSON.stringify({ message: "hi", model: id }) });
    assert.equal(r.status, 200);
  }
  const calls = logSince(n);
  assert.deepEqual(calls.map((c) => c.path), ["/azure/chat/completions", "/gemini/v1beta/openai/chat/completions", "/github/inference/chat/completions", "/models/chat/completions?api-version=2024-05-01-preview"]);
  assert.deepEqual(calls.map((c) => c.model), ["gpt-41-mini", "gemini-3.0-flash", "openai/gpt-4.1", "DeepSeek-V3-0324"]);
});

test("proxy: status, screenshot, manual action", async () => {
  const st = await srv.api("/api/agent");
  assert.equal(st.body.configured, true);
  assert.equal(st.body.agent.ok, true);
  const shot = await srv.api("/api/agent/screenshot?w=640");
  assert.equal(shot.status, 200);
  assert.equal(shot.headers.get("content-type"), "image/jpeg");
  assert.equal(shot.body[0], 0xff); assert.equal(shot.body[1], 0xd8);
  assert.equal(shot.headers.get("x-screen-width"), "1920");
  const a = await srv.api("/api/agent/action", { method: "POST", body: JSON.stringify({ type: "click", x: 0.5, y: 0.25, space: "norm" }) });
  assert.equal(a.status, 200);
  assert.deepEqual([a.body.x, a.body.y], [960, 270]);
  const bad = await srv.api("/api/agent/action", { method: "POST", body: JSON.stringify({ type: "format_c" }) });
  assert.equal(bad.status, 400);
  const tree = await srv.api("/api/agent/ui-tree");
  assert.equal(tree.body.foreground, "Fake Window");
});

test("instruction → screenshot → model → action → log (vision model)", async () => {
  const before = (await agentActions(agent)).length, n = model.log.length;
  const r = await run(srv, { instruction: "open notepad", model: "default" });
  assert.equal(r.status, 200);
  assert.equal(r.end.status, "done");
  assert.equal(r.end.text, "Notepad is open.");
  const types = r.events.map((e) => e.type);
  assert.deepEqual(types.filter((t) => t !== "ping"), ["session", "user", "observe", "step", "observe", "step", "observe", "step", "observe", "step", "end"]);
  const calls = logSince(n);
  assert.equal(calls.length, 4);
  assert.ok(calls.every((c) => c.hasImage && c.tools.includes("computer")), "vision model gets the screenshot and computer tools");
  const acts = (await agentActions(agent)).slice(before);
  assert.deepEqual(acts, [{ type: "key", key: "win", presses: 1 }, { type: "type", text: "notepad" }, { type: "key", key: "enter", presses: 1 }]);
  const s = await srv.api(`/api/agent/sessions/${r.session.id}`);
  assert.equal(s.body.status, "done");
  const steps = s.body.steps.filter((x) => x.kind === "step");
  assert.equal(steps.length, 4);
  const img = await srv.api(steps[0].shot);
  assert.equal(img.status, 200); assert.equal(img.body[0], 0xff, "replay screenshot stored");
  const list = await srv.api("/api/agent/sessions");
  assert.equal(list.body[0].id, r.session.id);
});

test("coordinates are scaled from the model's image space to the real screen", async () => {
  const before = (await agentActions(agent)).length;
  const r = await run(srv, { instruction: "text json click the middle", model: "gemini" });
  assert.equal(r.end.status, "done");
  const acts = (await agentActions(agent)).slice(before);
  assert.deepEqual(acts, [{ type: "click", x: 960, y: 540 }], "JSON-in-text fallback, 640,360 on a 1280x720 image = 960,540 on 1920x1080");
});

test("text-only model (DeepSeek) gets the UI tree, not the image", async () => {
  const n = model.log.length;
  const r = await run(srv, { instruction: "open notepad", model: "deepseek" });
  assert.equal(r.end.status, "done");
  const calls = logSince(n);
  assert.ok(calls.every((c) => !c.hasImage), "no image sent");
  assert.ok(calls[0].lastText.includes('Button "OK" at 960,540'), calls[0].lastText);
  assert.ok(calls.every((c) => c.path.startsWith("/models/chat/completions")));
});

test("GitHub DeepSeek (catalog) runs text-only with tools; DeepSeek-R1 without tool-calling uses JSON in text", async () => {
  let n = model.log.length;
  const r = await run(srv, { instruction: "open notepad", model: "github:deepseek/DeepSeek-V3-0324" });
  assert.equal(r.end.status, "done");
  let calls = logSince(n);
  assert.ok(calls.every((c) => c.model === "deepseek/DeepSeek-V3-0324" && !c.hasImage && c.tools.includes("computer") && c.path === "/github/inference/chat/completions"));
  const before = (await agentActions(agent)).length; n = model.log.length;
  const r2 = await run(srv, { instruction: "press start", model: "github:deepseek/DeepSeek-R1" });
  assert.equal(r2.end.status, "done"); assert.equal(r2.end.text, "Done via JSON text.");
  calls = logSince(n);
  assert.ok(calls.every((c) => c.tools.length === 0 && !c.hasImage), "no tools sent to R1");
  assert.deepEqual((await agentActions(agent)).slice(before), [{ type: "key", key: "win", presses: 1 }]);
});

test("model error falls back to Gemini (vision) for the rest of the run", async () => {
  const n = model.log.length;
  const r = await run(srv, { instruction: "open notepad", model: "github:broken/model" });
  assert.equal(r.end.status, "done");
  const note = r.events.find((e) => e.type === "note");
  assert.match(note.step.text, /Switched to Gemini.*500/);
  const calls = logSince(n);
  assert.equal(calls[0].model, "broken/model");
  assert.ok(calls.slice(1).every((c) => c.model === "gemini-3.0-flash" && c.hasImage));
  assert.equal(r.end.session.model, "Gemini (gemini-3.0-flash)");
});

test("max steps pauses, then \"continue\" resumes the same session", async () => {
  const r1 = await run(srv, { instruction: "long task", model: "default", max_steps: 3 });
  assert.equal(r1.end.status, "limit");
  assert.equal(r1.events.filter((e) => e.type === "step").length, 3);
  const n = model.log.length;
  const r2 = await run(srv, { instruction: "continue", model: "default" }); // no session id: resumes the latest
  assert.equal(r2.session.id, r1.session.id, "same session");
  assert.equal(r2.end.status, "done");
  assert.equal(r2.end.text, "Finished after continuing.");
  assert.ok(logSince(n)[0].toolTurns >= 3, "model saw the earlier steps");
  const s = (await srv.api(`/api/agent/sessions/${r1.session.id}`)).body;
  assert.deepEqual(s.steps.filter((x) => x.kind === "user").map((x) => x.text), ["long task", "continue"]);
});

test("ask_user waits; the follow-up message continues the session by id", async () => {
  const r1 = await run(srv, { instruction: "ask which file", model: "default" });
  assert.equal(r1.end.status, "waiting");
  assert.equal(r1.end.text, "Which file?");
  const r2 = await run(srv, { instruction: "report.docx", session_id: r1.session.id, model: "default" });
  assert.equal(r2.session.id, r1.session.id);
  assert.equal(r2.end.text, "Used your answer: report.docx");
});

test("Stop halts a run and no further actions happen", async () => {
  let stopped = false;
  const p = run(srv, { instruction: "slow clicking", model: "default", max_steps: 50 }, async (ev) => {
    if (ev.type === "step" && !stopped) { stopped = true; const s = await srv.api("/api/agent/stop", { method: "POST" }); assert.equal(s.body.stopped, 1); }
  });
  // while running, a second run is refused
  await sleep(300);
  const busy = await run(srv, { instruction: "other", model: "default" });
  assert.equal(busy.status, 409);
  const r = await p;
  assert.equal(r.end.status, "stopped");
  const steps = r.events.filter((e) => e.type === "step").length;
  assert.ok(steps <= 2, `stopped quickly (${steps} steps)`);
  const count = (await agentActions(agent)).length;
  await sleep(1500);
  assert.equal((await agentActions(agent)).length, count, "no actions after stop");
  assert.equal((await srv.api("/api/agent")).body.running, null);
});

test("agent secret mismatch is reported, not leaked", async () => {
  const s2 = await startServer({ AZURE_OPENAI_API_KEY: "x", AZURE_OPENAI_DEPLOYMENT: "m", AI_CHAT_URL: `${mp}/azure/chat/completions`, NEXUS_AGENT_URL: agent.url, NEXUS_AGENT_SECRET: "a-different-secret-that-is-wrong" });
  const shot = await s2.api("/api/agent/screenshot");
  assert.equal(shot.status, 502);
  assert.match(shot.body.error, /rejected/);
  const r = await run(s2, { instruction: "open notepad" });
  assert.equal(r.end.status, "error");
});

test("HTTPS agent with a pinned certificate fingerprint", async (t) => {
  let tlsAgent;
  try { tlsAgent = await startFakeAgent({ tls: true }); } catch (e) { return t.skip("cryptography not installed: " + e.message.slice(0, 80)); }
  const good = await startServer({ NEXUS_AGENT_URL: tlsAgent.url, NEXUS_AGENT_SECRET: AGENT_SECRET, NEXUS_AGENT_FINGERPRINT: tlsAgent.fingerprint });
  const ok = await good.api("/api/agent/screenshot");
  assert.equal(ok.status, 200);
  const bad = await startServer({ NEXUS_AGENT_URL: tlsAgent.url, NEXUS_AGENT_SECRET: AGENT_SECRET, NEXUS_AGENT_FINGERPRINT: "00".repeat(32) });
  const no = await bad.api("/api/agent/screenshot");
  assert.equal(no.status, 502);
  assert.match(no.body.error, /certificate/);
});

test("Azure DeepSeek endpoint forms: Foundry /models, openai/v1, openai/deployments, resource root", async () => {
  const cases = [[`${mp}/models`, "/models/chat/completions?api-version=2024-05-01-preview", "DeepSeek-R1"],
    [`${mp}/openai/v1/`, "/openai/v1/chat/completions", "DeepSeek-R1"],
    [`${mp}/openai/deployments/DeepSeek-R1`, "/openai/deployments/DeepSeek-R1/chat/completions?api-version=2024-10-21", undefined],
    [mp, "/openai/deployments/DeepSeek-R1/chat/completions?api-version=2024-10-21", undefined]];
  for (const [ep, path, m] of cases) {
    const s4 = await startServer({ AZURE_DEEPSEEK_ENDPOINT: ep, AZURE_DEEPSEEK_KEY: "k", AZURE_DEEPSEEK_DEPLOYMENT: "DeepSeek-R1" });
    const n = model.log.length;
    assert.equal((await s4.api("/api/chat", { method: "POST", body: JSON.stringify({ message: "hi", model: "deepseek" }) })).status, 200);
    assert.equal(model.log[n].path, path); assert.equal(model.log[n].model, m);
    s4.proc.kill();
  }
});

test("GitHub catalog down (retired service): still starts with GITHUB_MODELS_MODEL only", async () => {
  const s5 = await startServer({ GITHUB_MODELS_TOKEN: "t", GITHUB_MODELS_ENDPOINT: `${mp}/nothing-here/inference` });
  assert.deepEqual((await s5.api("/api/models")).body.map((m) => m.id), ["github:openai/gpt-4.1"]);
  assert.match(s5.log(), /catalog unavailable/);
  s5.proc.kill();
});

test("not configured: agent endpoints say so; existing features still work", async () => {
  const s3 = await startServer({});
  assert.equal((await s3.api("/api/agent")).body.configured, false);
  assert.equal((await s3.api("/api/agent/screenshot")).status, 501);
  assert.equal((await run(s3, { instruction: "x" })).status, 501);
  assert.deepEqual((await s3.api("/api/models")).body, []);
  const t = await s3.api("/api/tasks", { method: "POST", body: JSON.stringify({ project_id: "lace-theory", title: "still works" }) });
  assert.equal(t.status, 201);
  const h = await (await fetch(s3.base + "/api/health")).json();
  assert.equal(h.agent, false);
});
