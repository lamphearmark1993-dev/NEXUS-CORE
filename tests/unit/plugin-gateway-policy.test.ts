import {describe,expect,it} from "vitest";
import {evaluateToolInvocation,mcpServerRegistrationSchema,mcpToolDescriptorSchema,toolInvocationPolicyPreviewSchema} from "../../src/plugins/contracts.js";
const readTool={name:"search_docs",description:"Search approved project documents",inputSchema:{type:"object",properties:{query:{type:"string"}},required:["query"]},risk:"read_only",requiredScopes:["project.read"]} as const;
describe("MCP gateway contracts and policy",()=>{
 it("requires HTTPS for remote servers and immutable revisions for approved servers",()=>{
  const base={serverId:"trusted-server",displayName:"Trusted",transport:"streamable_http",publisher:"NEXUS",endpoint:"https://mcp.example.com/mcp",networkHosts:["mcp.example.com"]};
  expect(mcpServerRegistrationSchema.safeParse(base).success).toBe(true);
  expect(mcpServerRegistrationSchema.safeParse({...base,endpoint:"http://mcp.example.com/mcp"}).success).toBe(false);
  expect(mcpServerRegistrationSchema.safeParse({...base,approved:true}).success).toBe(false);
  expect(mcpServerRegistrationSchema.safeParse({...base,approved:true,pinnedRevision:"a".repeat(40)}).success).toBe(true);
 });
 it("requires executable identifiers for STDIO and blocks unknown transport",()=>{
  expect(mcpServerRegistrationSchema.safeParse({serverId:"local-server",displayName:"Local",transport:"stdio",publisher:"NEXUS"}).success).toBe(false);
  expect(mcpServerRegistrationSchema.safeParse({serverId:"local-server",displayName:"Local",transport:"stdio",publisher:"NEXUS",executable:"nexus-mcp-runner"}).success).toBe(true);
 });
 it("validates MCP tool descriptor shape",()=>{
  expect(mcpToolDescriptorSchema.safeParse(readTool).success).toBe(true);
  expect(mcpToolDescriptorSchema.safeParse({...readTool,name:"bad name"}).success).toBe(false);
 });
 it("allows only approved read-only tools with the exact granted scopes",()=>{
  expect(evaluateToolInvocation({serverApproved:true,tool:readTool,grantedScopes:["project.read"]}).allowed).toBe(true);
  expect(evaluateToolInvocation({serverApproved:true,tool:readTool,grantedScopes:[]}).allowed).toBe(false);
  expect(evaluateToolInvocation({serverApproved:false,tool:readTool,grantedScopes:["project.read"]}).allowed).toBe(false);
 });
 it("does not let a client assert server trust, scopes or human approval through the preview API",()=>{
  expect(toolInvocationPolicyPreviewSchema.safeParse({tool:readTool}).success).toBe(true);
  expect(toolInvocationPolicyPreviewSchema.safeParse({serverApproved:true,tool:readTool,grantedScopes:["project.read"],explicitHumanApproval:true}).success).toBe(false);
  const preview=toolInvocationPolicyPreviewSchema.parse({tool:readTool});
  expect(evaluateToolInvocation({serverApproved:false,tool:preview.tool,grantedScopes:[],explicitHumanApproval:false}).allowed).toBe(false);
 });
 it("blocks side effects until explicit human approval",()=>{
  const writeTool={...readTool,name:"create_issue",risk:"external_write"} as const;
  expect(evaluateToolInvocation({serverApproved:true,tool:writeTool,grantedScopes:["project.read"]}).allowed).toBe(false);
  expect(evaluateToolInvocation({serverApproved:true,tool:writeTool,grantedScopes:["project.read"],explicitHumanApproval:true}).effectiveMode).toBe("approved_action");
 });
 it("always requires approval for destructive and physical device tools",()=>{
  for(const risk of ["financial","destructive","physical_device","code_execution"] as const){
   const tool={...readTool,risk};
   expect(evaluateToolInvocation({serverApproved:true,tool,grantedScopes:["project.read"]}).requiresApproval).toBe(true);
  }
 });
});
