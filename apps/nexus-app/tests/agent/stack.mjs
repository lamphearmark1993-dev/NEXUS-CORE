// Starts fake VM agent + mock model/ARM + NEXUS server; prints one JSON line; runs until stdin closes.
import { startFakeAgent, startServer, startMockModel, killAll, freePort, AGENT_SECRET } from "./all.mjs";
const agent = await startFakeAgent();
const model = await startMockModel();
const mp = `http://127.0.0.1:${model.port}`;
const withVm = process.argv.includes("--vm");
const srv = await startServer({
  AZURE_OPENAI_API_KEY: "dummy", AZURE_OPENAI_DEPLOYMENT: "gpt-41-mini", AI_CHAT_URL: `${mp}/azure/chat/completions`,
  GEMINI_API_KEY: "dummy-gem", GEMINI_BASE_URL: `${mp}/gemini/v1beta/openai`,
  GITHUB_MODELS_TOKEN: "dummy-gh", GITHUB_MODELS_ENDPOINT: `${mp}/github/inference`,
  AZURE_DEEPSEEK_ENDPOINT: `${mp}/models`, AZURE_DEEPSEEK_KEY: "dummy-ds",
  NEXUS_AGENT_URL: withVm ? `http://127.0.0.1:${await freePort()}` : agent.url, NEXUS_AGENT_SECRET: AGENT_SECRET,
  ...(withVm ? { VM_RESOURCE_ID: "/arm/subscriptions/x/resourceGroups/rg/providers/Microsoft.Compute/virtualMachines/nexus-vm", AZURE_ARM_ENDPOINT: mp,
    IDENTITY_ENDPOINT: `${mp}/identity`, IDENTITY_HEADER: "h", VM_PUBLIC_HOST: "74.152.70.47" } : {})
});
console.log(JSON.stringify({ base: srv.base, agent: agent.url, mock: mp }));
process.stdin.resume();
process.stdin.on("end", () => { model.srv.close(); killAll(); process.exit(0); });
process.on("SIGTERM", () => { killAll(); process.exit(0); });
