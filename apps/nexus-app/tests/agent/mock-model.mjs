// Mock OpenAI-compatible chat/completions server that plays scripted computer-use turns.
// Records every request at GET /_log. Script is chosen from the first user instruction in the session:
//   "open notepad"  -> key win, type notepad, key enter, finish
//   "long ..."      -> clicks forever (for max-steps / continue); after a "continue" message it finishes
//   "slow ..."      -> clicks forever, each answer delayed 800 ms (for Stop)
//   "ask ..."       -> asks the user a question; after the answer it finishes
//   "text json ..." -> answers with a JSON action in plain text (no tool_calls), then finishes
//   anything else   -> finish immediately
import http from "node:http";
export function startMockModel(port = 0) {
  const log = [];
  const vm = { power: "deallocated" };
  const srv = http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/_log") { res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(log)); }
    if (req.method === "GET" && req.url.startsWith("/github/catalog/models")) {
      log.push({ path: req.url, auth: req.headers.authorization ? "bearer" : "none", catalog: true });
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify([
        { id: "openai/gpt-4.1", name: "OpenAI GPT-4.1", supported_input_modalities: ["text", "image"], capabilities: ["streaming", "tool-calling"] },
        { id: "deepseek/DeepSeek-V3-0324", name: "DeepSeek-V3-0324", supported_input_modalities: ["text"], capabilities: ["streaming", "tool-calling"] },
        { id: "deepseek/DeepSeek-R1", name: "DeepSeek-R1", supported_input_modalities: ["text"], capabilities: ["streaming", "reasoning"] },
        { id: "microsoft/phi-4", name: "Phi-4", supported_input_modalities: ["text"], capabilities: ["streaming"] }]));
    }
    if (req.method === "GET" && /\/models$/.test(req.url.split("?")[0])) {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ data: [{ id: "models/gemini-2.5-flash" }, { id: "models/gemini-3.0-flash" }, { id: "models/gemini-3.0-flash-preview" }] }));
    }
    // Mock managed identity + Azure Resource Manager for the VM (PC tab / Agent "Start PC")
    if (req.url.startsWith("/identity")) { res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify({ access_token: "mock-arm", expires_on: String(Math.floor(Date.now() / 1000) + 3600) })); }
    if (req.url.startsWith("/arm/")) {
      log.push({ path: req.url, method: req.method, arm: true });
      if (req.method === "POST" && req.url.includes("/start?")) { vm.power = "starting"; res.writeHead(202); return res.end(); }
      if (req.method === "POST" && req.url.includes("/deallocate?")) { vm.power = "deallocated"; res.writeHead(202); return res.end(); }
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ statuses: [{ code: "ProvisioningState/succeeded" }, { code: `PowerState/${vm.power}` }] }));
    }
    let b = ""; req.on("data", (c) => (b += c)); req.on("end", async () => {
      const j = JSON.parse(b || "{}");
      const users = j.messages.filter((m) => m.role === "user");
      const texts = users.map((m) => (typeof m.content === "string" ? m.content : m.content.find((c) => c.type === "text")?.text || ""));
      const first = (texts[0] || "").toLowerCase();
      const last = j.messages.at(-1);
      const hasImage = Array.isArray(last.content) && last.content.some((c) => c.type === "image_url");
      const toolTurns = j.messages.filter((m) => m.role === "assistant" && m.tool_calls?.length).length;
      log.push({ path: req.url, model: j.model, auth: req.headers.authorization ? "bearer" : req.headers["api-key"] ? "api-key" : "none",
        tools: (j.tools || []).map((t) => t.function.name), hasImage, lastText: typeof last.content === "string" ? last.content.slice(0, 400) : "", toolTurns, first });
      const call = (name, args) => ({ role: "assistant", content: `Doing ${name}`, tool_calls: [{ id: `c${log.length}`, type: "function", function: { name, arguments: JSON.stringify(args) } }] });
      let msg;
      const isAgent = String(j.messages[0]?.content || "").includes("NEXUS Agent");
      if (j.model === "broken/model") { res.writeHead(500, { "Content-Type": "application/json" }); return res.end('{"error":"mock outage"}'); }
      if (isAgent && !j.tools) { // no tool-calling (e.g. DeepSeek-R1): JSON actions in text, with a <think> block
        const turns = j.messages.filter((m) => m.role === "assistant" && String(m.content || "").includes("```json")).length;
        const a = turns ? { action: "finish", summary: "Done via JSON text." } : { action: "key", key: "win" };
        msg = { role: "assistant", content: "<think>planning</think>\n```json\n" + JSON.stringify(a) + "\n```" };
      } else
      if (!j.tools?.some((t) => t.function.name === "computer")) msg = { role: "assistant", content: "Chat reply from " + (j.model || "azure") };
      else if (first.startsWith("open notepad")) msg = [call("computer", { action: "key", key: "win" }), call("computer", { action: "type", text: "notepad" }),
        call("computer", { action: "key", key: "enter" }), call("finish", { summary: "Notepad is open.", success: true })][Math.min(toolTurns, 3)];
      else if (first.startsWith("long")) msg = texts.some((t) => /^continue/i.test(t)) && toolTurns >= 3 + 1 ? call("finish", { summary: "Finished after continuing." }) : call("computer", { action: "click", x: 100 + toolTurns, y: 200 });
      else if (first.startsWith("slow")) { await new Promise((r) => setTimeout(r, 800)); msg = call("computer", { action: "click", x: 50, y: 60 }); }
      else if (first.startsWith("ask")) msg = texts.length > 2 ? call("finish", { summary: "Used your answer: " + texts[1] }) : call("ask_user", { question: "Which file?" });
      else if (first.startsWith("text json")) msg = toolTurns ? { role: "assistant", content: "All done." } : { role: "assistant", content: 'I will click.\n```json\n{"action":"click","x":640,"y":360}\n```' };
      else msg = call("finish", { summary: "Nothing to do." });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: msg }] }));
    });
  });
  return new Promise((r) => srv.listen(port, "127.0.0.1", () => r({ srv, port: srv.address().port, log, vm })));
}
if (process.argv[1]?.endsWith("mock-model.mjs")) startMockModel(Number(process.argv[2] || 3399)).then(({ port }) => console.log("mock model on", port));
