import { randomUUID } from "node:crypto";
import type { FastifyInstance,FastifyReply,FastifyRequest } from "fastify";
import type { PoolClient } from "pg";
import { z } from "zod";
import { authenticate } from "../auth.js";
import { pool } from "../db.js";
import { appendAuditEventInTransaction } from "../audit/audit.js";
import { mcpServerApprovalEvidenceSchema,mcpServerRegistrationRequestSchema } from "./contracts.js";

type Params={projectId?:string;serverId?:string};
type SubjectRequest=FastifyRequest&{authenticatedSubject:{subjectId:string;claims:Record<string,unknown>}|null};
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function fail(reply:FastifyReply,status:number,code:string,message:string){return reply.code(status).send({error:{code,message}});}
function isHuman(request:FastifyRequest){return (request as SubjectRequest).authenticatedSubject?.claims["nexus:principal_type"]==="human";}
async function membership(client:PoolClient,projectId:string,subjectId:string){
 const result=await client.query<{role:string}>(`SELECT role FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' FOR SHARE`,[projectId,subjectId]);
 return result.rows[0]?.role??null;
}
export async function mcpRegistryRoutes(app:FastifyInstance){
 app.get("/v1/projects/:projectId/plugins/servers",{preHandler:authenticate},async(request,reply)=>{
  const {projectId}=(request.params as Params);
  if(!projectId||!uuidPattern.test(projectId))return fail(reply,400,"VALIDATION_ERROR","A valid projectId is required");
  const subjectId=request.authenticatedSubject!.subjectId;
  const access=await pool.query("SELECT 1 FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' LIMIT 1",[projectId,subjectId]);
  if(!access.rowCount)return fail(reply,404,"NOT_FOUND","Project not found");
  const result=await pool.query(`SELECT server_id AS "serverId",display_name AS "displayName",transport,endpoint,publisher,
   pinned_revision AS "pinnedRevision",review_status AS "reviewStatus",license_spdx AS "licenseSpdx",
   sbom_sha256 AS "sbomSha256",created_at AS "createdAt",updated_at AS "updatedAt"
   FROM mcp_servers WHERE project_id=$1 ORDER BY updated_at DESC LIMIT 100`,[projectId]);
  return {items:result.rows};
 });
 app.post("/v1/projects/:projectId/plugins/servers",{preHandler:authenticate},async(request,reply)=>{
  const {projectId}=(request.params as Params);
  if(!projectId||!uuidPattern.test(projectId))return fail(reply,400,"VALIDATION_ERROR","A valid projectId is required");
  const parsed=mcpServerRegistrationRequestSchema.safeParse(request.body);
  if(!parsed.success)return fail(reply,400,"VALIDATION_ERROR","Invalid MCP server registration; a pinned immutable revision is required");
  const subjectId=request.authenticatedSubject!.subjectId;
  const client=await pool.connect();
  try{
   await client.query("BEGIN");
   const role=await membership(client,projectId,subjectId);
   if(!role){await client.query("ROLLBACK");return fail(reply,404,"NOT_FOUND","Project not found");}
   if(!["owner","admin","member"].includes(role)){await client.query("ROLLBACK");return fail(reply,403,"FORBIDDEN","Insufficient project permissions");}
   const s=parsed.data;
   const result=await client.query(`INSERT INTO mcp_servers
    (id,project_id,server_id,display_name,transport,endpoint,executable,arguments,publisher,pinned_revision,network_hosts,requested_scopes,review_status,created_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11::jsonb,$12::jsonb,'pending',$13)
    ON CONFLICT(project_id,server_id) DO NOTHING
    RETURNING server_id AS "serverId",display_name AS "displayName",transport,review_status AS "reviewStatus",pinned_revision AS "pinnedRevision",created_at AS "createdAt"`,
    [randomUUID(),projectId,s.serverId,s.displayName,s.transport,s.endpoint??null,s.executable??null,JSON.stringify(s.arguments),s.publisher,s.pinnedRevision,JSON.stringify(s.networkHosts),JSON.stringify(s.requestedScopes),subjectId]);
   if(!result.rowCount){await client.query("ROLLBACK");return fail(reply,409,"ALREADY_EXISTS","An MCP server with this project-scoped identifier already exists");}
   await appendAuditEventInTransaction(client,{projectId,actorSubjectId:subjectId,eventType:"mcp_server.registered",correlationId:request.id,resourceType:"mcp_server",resourceId:s.serverId,payload:{serverId:s.serverId,transport:s.transport,pinnedRevision:s.pinnedRevision,reviewStatus:"pending"}});
   await client.query("COMMIT");
   return reply.code(201).send(result.rows[0]);
  }catch(error){try{await client.query("ROLLBACK");}catch{}throw error;}finally{client.release();}
 });
 app.post("/v1/projects/:projectId/plugins/servers/:serverId/approve",{preHandler:authenticate},async(request,reply)=>{
  const {projectId,serverId}=(request.params as Params);
  if(!projectId||!uuidPattern.test(projectId)||!serverId)return fail(reply,400,"VALIDATION_ERROR","A valid projectId and serverId are required");
  if(!isHuman(request))return fail(reply,403,"HUMAN_APPROVAL_REQUIRED","Only an authenticated human principal may approve an MCP server");
  const parsed=mcpServerApprovalEvidenceSchema.safeParse(request.body);
  if(!parsed.success)return fail(reply,400,"VALIDATION_ERROR","License, SBOM and security evidence are required");
  const subjectId=request.authenticatedSubject!.subjectId;
  const client=await pool.connect();
  try{
   await client.query("BEGIN");
   const role=await membership(client,projectId,subjectId);
   if(!role){await client.query("ROLLBACK");return fail(reply,404,"NOT_FOUND","Project not found");}
   if(!["owner","admin"].includes(role)){await client.query("ROLLBACK");return fail(reply,403,"FORBIDDEN","Only project owners or admins may approve MCP servers");}
   const locked=await client.query("SELECT server_id,review_status FROM mcp_servers WHERE project_id=$1 AND server_id=$2 FOR UPDATE",[projectId,serverId]);
   if(!locked.rowCount){await client.query("ROLLBACK");return fail(reply,404,"NOT_FOUND","MCP server not found");}
   if(locked.rows[0].review_status!=="pending"){await client.query("ROLLBACK");return fail(reply,409,"INVALID_REVIEW_STATE","Only pending MCP servers can be approved");}
   const e=parsed.data;
   const updated=await client.query(`UPDATE mcp_servers SET review_status='approved',license_spdx=$3,license_text_sha256=$4,
    license_evidence_url=$5,sbom_sha256=$6,security_evidence_url=$7,security_review_notes=$8,
    reviewed_by=$9,reviewed_at=now(),updated_at=now()
    WHERE project_id=$1 AND server_id=$2
    RETURNING server_id AS "serverId",review_status AS "reviewStatus",reviewed_at AS "reviewedAt"`,
    [projectId,serverId,e.licenseSpdx,e.licenseTextSha256,e.licenseEvidenceUrl,e.sbomSha256,e.securityEvidenceUrl,e.securityReviewNotes,subjectId]);
   await appendAuditEventInTransaction(client,{projectId,actorSubjectId:subjectId,eventType:"mcp_server.approved",correlationId:request.id,resourceType:"mcp_server",resourceId:serverId,payload:{serverId,licenseSpdx:e.licenseSpdx,licenseTextSha256:e.licenseTextSha256,sbomSha256:e.sbomSha256,securityEvidenceUrl:e.securityEvidenceUrl}});
   await client.query("COMMIT");
   return updated.rows[0];
  }catch(error){try{await client.query("ROLLBACK");}catch{}throw error;}finally{client.release();}
 });
}
