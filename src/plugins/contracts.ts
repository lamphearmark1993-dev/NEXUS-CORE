import { z } from "zod";
import { pluginCandidates } from "./catalog.js";

function booleanSchema(){return z.boolean().default(false);}
const mcpServerRegistrationBaseSchema=z.object({
 serverId:z.string().regex(/^[a-z][a-z0-9-]{2,90}$/),
 displayName:z.string().trim().min(1).max(160),
 transport:z.enum(["stdio","streamable_http","sse_legacy"]),
 endpoint:z.string().url().optional(),
 executable:z.string().trim().min(1).max(200).optional(),
 arguments:z.array(z.string().max(500)).max(50).default([]),
 publisher:z.string().trim().min(1).max(200),
 pinnedRevision:z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/).optional(),
 approved:booleanSchema(),
 requestedScopes:z.array(z.enum(["project.read","repository.read","knowledge.read","workflow.read","project.write","repository.propose_change","workflow.execute","device.control"])).default([]),
 networkHosts:z.array(z.string().trim().min(3).max(253).refine(host=>{const labels=host.split(".");return labels.length>=2&&/^[a-z]{2,63}$/i.test(labels[labels.length-1]??"")&&labels.slice(0,-1).every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))&&!/\.(?:local|internal|localhost)$/i.test(host)&&!/^localhost$/i.test(host);})).max(30).default([]),
}).strict();
function refineMcpServerRegistration(v:z.infer<typeof mcpServerRegistrationBaseSchema>,c:z.RefinementCtx){
 if(v.transport==="streamable_http"||v.transport==="sse_legacy"){
  if(!v.endpoint)c.addIssue({code:z.ZodIssueCode.custom,path:["endpoint"],message:"HTTP transports require a registered endpoint"});
  else {try{const u=new URL(v.endpoint);if(u.protocol!=="https:"||u.username||u.password)c.addIssue({code:z.ZodIssueCode.custom,path:["endpoint"],message:"Remote MCP endpoints must use HTTPS without embedded credentials"});
   const host=u.hostname.toLowerCase();
   if(host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local")||host.endsWith(".internal")||host.includes(":")||(host.split(".").length===4&&host.split(".").every(part=>part!==""&&Number.isInteger(Number(part))&&Number(part)>=0&&Number(part)<=255)))c.addIssue({code:z.ZodIssueCode.custom,path:["endpoint"],message:"Remote MCP endpoints cannot target local or IP-literal hosts"});
   if(!v.networkHosts.includes(host))c.addIssue({code:z.ZodIssueCode.custom,path:["networkHosts"],message:"The endpoint hostname must appear in the requested network host allowlist"});}catch{}}
  if(v.executable)c.addIssue({code:z.ZodIssueCode.custom,path:["executable"],message:"Remote MCP servers cannot specify a local executable"});
 }
 if(v.transport==="stdio"&&!v.executable)c.addIssue({code:z.ZodIssueCode.custom,path:["executable"],message:"STDIO servers require an executable identifier"});
 if(v.transport==="stdio"&&v.endpoint)c.addIssue({code:z.ZodIssueCode.custom,path:["endpoint"],message:"STDIO servers cannot specify a remote endpoint"});
 if(v.approved&&(!v.pinnedRevision||v.pinnedRevision.length<40))c.addIssue({code:z.ZodIssueCode.custom,path:["pinnedRevision"],message:"Approved servers require an immutable pinned revision"});
}
export const mcpServerRegistrationSchema=mcpServerRegistrationBaseSchema.superRefine(refineMcpServerRegistration);
export const mcpServerRegistrationRequestSchema=mcpServerRegistrationBaseSchema.extend({
 pinnedRevision:z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/),
 approved:z.literal(false).default(false)
}).strict().superRefine(refineMcpServerRegistration);
export const mcpServerApprovalEvidenceSchema=z.object({
 licenseSpdx:z.string().trim().min(1).max(120),
 licenseTextSha256:z.string().regex(/^[a-f0-9]{64}$/),
 licenseEvidenceUrl:z.string().url().refine(v=>v.startsWith("https://")),
 sbomSha256:z.string().regex(/^[a-f0-9]{64}$/),
 securityEvidenceUrl:z.string().url().refine(v=>v.startsWith("https://")),
 securityReviewNotes:z.string().trim().min(20).max(4000)
}).strict();

export const mcpToolDescriptorSchema=z.object({
 name:z.string().regex(/^[A-Za-z0-9_.-]{1,128}$/),
 description:z.string().max(4000).default(""),
 inputSchema:z.record(z.unknown()),
 risk:z.enum(["read_only","external_write","financial","destructive","physical_device","code_execution"]),
 requiredScopes:z.array(z.string().min(1).max(160)).max(30).default([]),
}).strict();
export type McpToolDescriptor=z.infer<typeof mcpToolDescriptorSchema>;
export const toolInvocationPolicyInputSchema=z.object({
 serverApproved:z.boolean(),
 tool:mcpToolDescriptorSchema,
 grantedScopes:z.array(z.string()).default([]),
 explicitHumanApproval:z.boolean().default(false),
 taskPrincipal:z.enum(["human","agent","system"]).default("agent"),
}).strict();
export const toolInvocationPolicyPreviewSchema=z.object({tool:mcpToolDescriptorSchema}).strict();
export type ToolInvocationDecision={allowed:boolean;requiresApproval:boolean;reason:string;effectiveMode:"deny"|"read_only"|"approved_action"};
export function evaluateToolInvocation(input:z.input<typeof toolInvocationPolicyInputSchema>):ToolInvocationDecision{
 const parsed=toolInvocationPolicyInputSchema.safeParse(input);
 if(!parsed.success)return {allowed:false,requiresApproval:true,reason:"Invalid tool invocation policy input",effectiveMode:"deny"};
 const value=parsed.data;
 if(!value.serverApproved)return {allowed:false,requiresApproval:true,reason:"MCP server is not approved",effectiveMode:"deny"};
 const missing=value.tool.requiredScopes.filter(scope=>!value.grantedScopes.includes(scope));
 if(missing.length)return {allowed:false,requiresApproval:true,reason:`Missing required scopes: ${missing.join(", ")}`,effectiveMode:"deny"};
 if(value.tool.risk==="read_only")return {allowed:true,requiresApproval:false,reason:"Approved read-only tool with granted scopes",effectiveMode:"read_only"};
 if(!value.explicitHumanApproval)return {allowed:false,requiresApproval:true,reason:"Side-effecting tools require explicit human approval",effectiveMode:"deny"};
 return {allowed:true,requiresApproval:false,reason:"Explicit human approval recorded for this invocation",effectiveMode:"approved_action"};
}
export function getPluginCatalogSnapshot(){
 return pluginCandidates.map(({id,repository,url,purpose,domain,integrationStyle,priority,status,licenseFinding,licenseScopeNote,fit,securityNotes,prerequisites})=>({
  id,repository,url,purpose,domain,integrationStyle,priority,status,licenseFinding,licenseScopeNote,fit,securityNotes,prerequisites
 }));
}

export const mcpServerRegistrationRequestSchema=mcpServerRegistrationSchema.extend({
 pinnedRevision:z.string().regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/),
 approved:z.literal(false).default(false)
}).strict();
export const mcpServerApprovalEvidenceSchema=z.object({
 licenseSpdx:z.string().trim().min(1).max(120),
 licenseTextSha256:z.string().regex(/^[a-f0-9]{64}$/),
 licenseEvidenceUrl:z.string().url().refine(v=>v.startsWith("https://")),
 sbomSha256:z.string().regex(/^[a-f0-9]{64}$/),
 securityEvidenceUrl:z.string().url().refine(v=>v.startsWith("https://")),
 securityReviewNotes:z.string().trim().min(20).max(4000)
}).strict();
