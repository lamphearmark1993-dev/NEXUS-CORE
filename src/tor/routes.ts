import { createHash, randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { PoolClient } from "pg";
import { z } from "zod";
import { authenticate } from "../auth.js";
import { pool } from "../db.js";
import { appendAuditEventInTransaction } from "../audit/audit.js";
import { onionSearchQuerySchema, onionWebsiteInputSchema, onionWebsiteReviewSchema } from "./contracts.js";

type SubjectRequest = FastifyRequest & { authenticatedSubject: { subjectId: string; claims: Record<string, unknown> } | null };
type Params = { projectId?: string; websiteId?: string };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fail(reply: FastifyReply, status: number, code: string, message: string) {
  return reply.code(status).send({ error: { code, message } });
}
function human(request: FastifyRequest) {
  return (request as SubjectRequest).authenticatedSubject?.claims["nexus:principal_type"] === "human";
}
async function access(request: FastifyRequest, reply: FastifyReply, projectId: string) {
  const subjectId = (request as SubjectRequest).authenticatedSubject!.subjectId;
  const result = await pool.query<{ role: string }>(
    "SELECT role FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' LIMIT 1",
    [projectId, subjectId]
  );
  if (!result.rowCount) {
    await fail(reply, 404, "NOT_FOUND", "Project not found");
    return null;
  }
  return { subjectId, role: result.rows[0].role };
}
async function lockAccess(client: PoolClient, projectId: string, subjectId: string) {
  const result = await client.query<{ role: string }>(
    "SELECT role FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' FOR SHARE",
    [projectId, subjectId]
  );
  return result.rows[0]?.role ?? null;
}

export async function torDirectoryRoutes(app: FastifyInstance) {
  app.get("/v1/projects/:projectId/tor-websites", { preHandler: authenticate }, async (request, reply) => {
    const { projectId } = request.params as Params;
    if (!projectId || !uuidPattern.test(projectId)) return fail(reply, 400, "VALIDATION_ERROR", "A valid projectId is required");
    if (!await access(request, reply, projectId)) return;
    const parsed = onionSearchQuerySchema.safeParse(request.query);
    if (!parsed.success) return fail(reply, 400, "VALIDATION_ERROR", "Invalid Tor directory search");
    const { q, category, limit } = parsed.data;
    const result = await pool.query(
      `SELECT id, url, title, summary, category, language, discovery_method AS "discoveryMethod",
              review_status AS "reviewStatus", first_seen_at AS "firstSeenAt", last_verified_at AS "lastVerifiedAt"
       FROM tor_directory_entries
       WHERE project_id=$1 AND review_status='approved'
         AND ($2::text IS NULL OR category=$2)
         AND ($3::text IS NULL OR search_document @@ plainto_tsquery('simple', $3))
       ORDER BY last_verified_at DESC NULLS LAST, title ASC LIMIT $4`,
      [projectId, category ?? null, q ?? null, limit]
    );
    return { items: result.rows, discoveryMode: "curated_index", liveTorCrawlEnabled: false };
  });

  app.post("/v1/projects/:projectId/tor-websites", { preHandler: authenticate }, async (request, reply) => {
    const { projectId } = request.params as Params;
    if (!projectId || !uuidPattern.test(projectId)) return fail(reply, 400, "VALIDATION_ERROR", "A valid projectId is required");
    const parsed = onionWebsiteInputSchema.safeParse(request.body);
    if (!parsed.success) return fail(reply, 400, "VALIDATION_ERROR", "Invalid v3 onion website entry");
    const member = await access(request, reply, projectId);
    if (!member) return;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const role = await lockAccess(client, projectId, member.subjectId);
      if (!role) { await client.query("ROLLBACK"); return fail(reply, 404, "NOT_FOUND", "Project not found"); }
      if (!["owner", "admin", "member"].includes(role)) { await client.query("ROLLBACK"); return fail(reply, 403, "FORBIDDEN", "Insufficient project permissions"); }
      const entry = parsed.data;
      const inserted = await client.query(
        `INSERT INTO tor_directory_entries
          (id, project_id, url, title, summary, category, language, discovery_method, source_reference, review_status, submitted_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'needs_review',$10)
         ON CONFLICT (project_id, url) DO NOTHING
         RETURNING id, url, title, category, review_status AS "reviewStatus", first_seen_at AS "firstSeenAt"`,
        [randomUUID(), projectId, entry.url, entry.title, entry.summary, entry.category, entry.language,
          entry.discoveryMethod, entry.sourceReference ?? null, member.subjectId]
      );
      if (!inserted.rowCount) {
        await client.query("ROLLBACK");
        return fail(reply, 409, "DUPLICATE_ENTRY", "This onion website is already in the project directory");
      }
      await appendAuditEventInTransaction(client, {
        projectId, actorSubjectId: member.subjectId, eventType: "tor_directory.entry_submitted",
        correlationId: request.id, resourceType: "tor_directory_entry", resourceId: inserted.rows[0].id,
        payload: { category: entry.category, discoveryMethod: entry.discoveryMethod, reviewStatus: "needs_review" }
      });
      await client.query("COMMIT");
      return reply.code(201).send(inserted.rows[0]);
    } catch (cause) {
      try { await client.query("ROLLBACK"); } catch { /* transaction already aborted */ }
      if ((cause as { code?: string }).code === "23505") return fail(reply, 409, "DUPLICATE_ENTRY", "This onion website is already in the project directory");
      throw cause;
    } finally {
      client.release();
    }
  });

  app.post("/v1/projects/:projectId/tor-websites/:websiteId/review", { preHandler: authenticate }, async (request, reply) => {
    const { projectId, websiteId } = request.params as Params;
    if (!projectId || !uuidPattern.test(projectId) || !websiteId || !uuidPattern.test(websiteId)) return fail(reply, 400, "VALIDATION_ERROR", "Valid projectId and websiteId are required");
    const parsed = onionWebsiteReviewSchema.safeParse(request.body);
    if (!parsed.success) return fail(reply, 400, "VALIDATION_ERROR", "Invalid review payload");
    if (!human(request)) return fail(reply, 403, "HUMAN_REVIEW_REQUIRED", "Only a human principal may approve directory entries");
    const member = await access(request, reply, projectId);
    if (!member) return;
    if (!["owner", "admin"].includes(member.role)) return fail(reply, 403, "FORBIDDEN", "Directory review requires project owner or admin");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const role = await lockAccess(client, projectId, member.subjectId);
      if (!role) { await client.query("ROLLBACK"); return fail(reply, 404, "NOT_FOUND", "Project not found"); }
      if (!["owner", "admin"].includes(role)) { await client.query("ROLLBACK"); return fail(reply, 403, "FORBIDDEN", "Directory review requires project owner or admin"); }
      const updated = await client.query(
        `UPDATE tor_directory_entries SET review_status=$3, reviewed_by=$4,
           review_note_sha256=$5, last_verified_at=CASE WHEN $3='approved' THEN now() ELSE last_verified_at END,
           updated_at=now()
         WHERE id=$1 AND project_id=$2
         RETURNING id, url, title, review_status AS "reviewStatus", last_verified_at AS "lastVerifiedAt"`,
        [websiteId, projectId, parsed.data.status, member.subjectId,
          createHash("sha256").update(parsed.data.reviewNote).digest("hex")]
      );
      if (!updated.rowCount) { await client.query("ROLLBACK"); return fail(reply, 404, "NOT_FOUND", "Tor directory entry not found"); }
      await appendAuditEventInTransaction(client, {
        projectId, actorSubjectId: member.subjectId, eventType: "tor_directory.entry_reviewed",
        correlationId: request.id, resourceType: "tor_directory_entry", resourceId: websiteId,
        payload: { status: parsed.data.status, reviewNoteDigest: createHash("sha256").update(parsed.data.reviewNote).digest("hex") }
      });
      await client.query("COMMIT");
      return updated.rows[0];
    } catch (cause) {
      try { await client.query("ROLLBACK"); } catch { /* transaction already aborted */ }
      throw cause;
    } finally {
      client.release();
    }
  });
}
