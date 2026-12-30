import {describe,expect,it} from "vitest";
import {getPluginCandidates,pluginCandidateCount,pluginCandidates,pluginCandidateSchema} from "../../src/plugins/catalog.js";
describe("NEXUS plugin discovery catalogue",()=>{
 it("contains a curated, deduplicated set of candidates",()=>{
  expect(pluginCandidateCount).toBeGreaterThanOrEqual(25);
  expect(new Set(pluginCandidates.map(x=>x.id)).size).toBe(pluginCandidateCount);
  expect(new Set(pluginCandidates.map(x=>x.repository)).size).toBe(pluginCandidateCount);
 });
 it("keeps every candidate in discovery rather than pretending it is integrated",()=>{
  expect(pluginCandidates.every(x=>x.status==="discovered")).toBe(true);
  expect(pluginCandidates.every(x=>x.immutableRevisionRequired&&x.sandboxRequired&&x.humanApprovalRequired)).toBe(true);
 });
 it("requires license scope notes and HTTPS GitHub source links",()=>{
  for(const candidate of pluginCandidates){
   expect(candidate.licenseScopeNote.length).toBeGreaterThan(10);
   expect(candidate.url.startsWith("https://github.com/")).toBe(true);
   expect(pluginCandidateSchema.safeParse(candidate).success).toBe(true);
  }
 });
 it("filters by domain without changing the underlying catalogue",()=>{
  const science=getPluginCandidates("science_astronomy");
  expect(science.length).toBeGreaterThanOrEqual(2);
  expect(science.every(x=>x.domain==="science_astronomy")).toBe(true);
 });
 it("includes local model, RAG, policy, secrets and coding-agent candidates",()=>{
  const ids=new Set(pluginCandidates.map(x=>x.id));
  for(const id of ["openhands-agent","litellm-gateway","vllm-inference","ollama-runtime","haystack-rag","llamaindex-framework","dify-workflows","openbao-secrets","opa-policy","betterleaks-secrets-scan"])expect(ids.has(id)).toBe(true);
 });
 it("marks custom/fair-code/mixed license projects as conditional where needed",()=>{
  expect(pluginCandidates.find(x=>x.id==="n8n-automation")?.fit).toBe("conditional");
  expect(pluginCandidates.find(x=>x.id==="langfuse-observability")?.licenseFinding).toBe("mixed_or_custom");
 });
});
