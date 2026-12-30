import {describe,expect,it} from "vitest";
import {mcpServerApprovalEvidenceSchema,mcpServerRegistrationRequestSchema} from "../../src/plugins/contracts.js";
describe("persistent MCP server registry contracts",()=>{
 const remote={serverId:"nexus-docs",displayName:"NEXUS Docs",transport:"streamable_http",endpoint:"https://tools.example.com/mcp",publisher:"NEXUS",pinnedRevision:"a".repeat(40),requestedScopes:["project.read"],networkHosts:["tools.example.com"]};
 it("requires immutable revisions and always creates registrations pending",()=>{
  expect(mcpServerRegistrationRequestSchema.safeParse({...remote,approved:true}).success).toBe(false);
  expect(mcpServerRegistrationRequestSchema.parse(remote).approved).toBe(false);
  expect(mcpServerRegistrationRequestSchema.safeParse({...remote,pinnedRevision:"main"}).success).toBe(false);
 });
 it("enforces HTTPS and mutually exclusive local and remote transports",()=>{
  expect(mcpServerRegistrationRequestSchema.safeParse({...remote,endpoint:"http://tools.example.com/mcp"}).success).toBe(false);
  expect(mcpServerRegistrationRequestSchema.safeParse({...remote,executable:"untrusted-command"}).success).toBe(false);
  expect(mcpServerRegistrationRequestSchema.safeParse({...remote,networkHosts:["bad host"]}).success).toBe(false);
  expect(mcpServerRegistrationRequestSchema.safeParse({...remote,networkHosts:["127.0.0.1"]}).success).toBe(false);
  expect(mcpServerRegistrationRequestSchema.safeParse({...remote,endpoint:"https://other.example.com/mcp"}).success).toBe(false);
  expect(mcpServerRegistrationRequestSchema.safeParse({...remote,endpoint:"https://127.0.0.1/mcp",networkHosts:["127.0.0.1"]}).success).toBe(false);
 });
 it("requires local executable identifiers and no remote endpoint for STDIO",()=>{
  const local={serverId:"local-tools",displayName:"Local tools",transport:"stdio",publisher:"NEXUS",pinnedRevision:"b".repeat(40),executable:"nexus-mcp-runner"};
  expect(mcpServerRegistrationRequestSchema.safeParse(local).success).toBe(true);
  expect(mcpServerRegistrationRequestSchema.safeParse({...local,endpoint:"https://tools.example.com"}).success).toBe(false);
 });
 it("requires license, SBOM and security evidence for human review",()=>{
  const evidence={licenseSpdx:"MIT",licenseTextSha256:"a".repeat(64),licenseEvidenceUrl:"https://evidence.example/license",sbomSha256:"b".repeat(64),securityEvidenceUrl:"https://evidence.example/scan",securityReviewNotes:"Reviewed pinned source, dependency inventory and security scan findings."};
  expect(mcpServerApprovalEvidenceSchema.safeParse(evidence).success).toBe(true);
  expect(mcpServerApprovalEvidenceSchema.safeParse({...evidence,sbomSha256:"bad"}).success).toBe(false);
  expect(mcpServerApprovalEvidenceSchema.safeParse({...evidence,securityEvidenceUrl:"http://evidence.example/scan"}).success).toBe(false);
 });
});
