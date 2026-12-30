import { createHash, randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { PoolClient } from "pg";
import { z } from "zod";
import { authenticate } from "../auth.js";
import { pool } from "../db.js";
import { appendAuditEventInTransaction } from "../audit/audit.js";
import {
  capabilityPackManifestSchema,
  upstreamSourceManifestSchema,
  sourceIntakeStatusSchema
} from "./contracts.js";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// State changes are human-reviewed; evidence-gated states cannot be promoted by registry metadata alone.
const transitions: Record<string, string[]> = {
  discovered: ["metadata_incomplete", "license_review_required", "security_review_required", "evaluation_queued", "blocked"],
  metadata_incomplete: ["license_review_required", "security_review_required", "blocked"],
  license_review_required: ["security_review_required", "blocked"],
  security_review_required: ["evaluation_queued", "blocked"],
  evaluation_queued: ["sandbox_evaluated", "blocked"],
  sandbox_evaluated: ["approved_for_integration", "blocked"],
  approved_for_integration: ["integrated_unverified", "blocked"],
  integrated_unverified: ["verified", "blocked"],
  verified: ["production_eligible", "deprecated", "blocked"],
  production_eligible: ["deprecated", "blocked"],
  blocked: ["deprecated"],
  deprecated: []
};

type Params = { projectId?: string; sourceId?: string; capabilityId?: string };
type SubjectRequest = FastifyRequest & { authenticatedSubject: { subjectId: string; claims: Record<string, unknown> } | null };

async function projectRole(request: FastifyRequest, reply: FastifyReply, projectId: string) {
  const subjectId = (request as SubjectRequest).authenticatedSubject!.subjectId;
  const result = await pool.query(
    "SELECT role FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' LIMIT 1",
    [projectId, subjectId]
  );
  if (result.rowCount === 0) {
    await reply.code(404).send({ error: { code: "NOT_FOUND", message: "Project not found" } });
    return null;
  }
  return { role: result.rows[0].role as string, subjectId };
}

async function lockProjectMembership(client: PoolClient, projectId: string, subjectId: string): Promise<string | null> {
  const result = await client.query<{ role: string }>(
    "SELECT role FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' FOR SHARE",
    [projectId, subjectId]
  );
  return result.rows[0]?.role ?? null;
}
function validProjectId(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}

function isHuman(request: FastifyRequest) {
  return (request as SubjectRequest).authenticatedSubject?.claims["nexus:principal_type"] === "human";
}

function error(reply: FastifyReply, status: number, code: string, message: string) {
  return reply.code(status).send({ error: { code, message } });
}

export async function capabilityRoutes(app: FastifyInstance) {
  app.get("/v1/projects/:projectId/capabilities", { preHandler: authenticate }, async (request, reply) => {
    const projectId = (request.params as Params).projectId;
    if (!validProjectId(projectId)) return error(reply, 400, "VALIDATION_ERROR", "A valid projectId is required");
    const access = await projectRole(request, reply, projectId);
    if (!access) return;
    const result = await pool.query(
      `SELECT cp.id, cp.capability_id AS "capabilityId", cp.name, cp.domain, cp.description,
              cp.semantic_version AS version, cp.integration_mode AS "integrationMode",
              cp.lifecycle_status AS "lifecycleStatus", cp.network_policy AS "networkPolicy",
              cp.sandbox_required AS "sandboxRequired", cp.sbom_sha256 AS "sbomSha256",
              cp.created_at AS "createdAt", cp.updated_at AS "updatedAt"
       FROM capability_packs cp WHERE cp.project_id=$1 ORDER BY cp.updated_at DESC LIMIT 100`,
      [projectId]
    );
    return { items: result.rows };
  });

  app.get("/v1/projects/:projectId/capability-sources", { preHandler: authenticate }, async (request, reply) => {
    const projectId = (request.params as Params).projectId;
    if (!validProjectId(projectId)) return error(reply, 400, "VALIDATION_ERROR", "A valid projectId is required");
    const access = await projectRole(request, reply, projectId);
    if (!access) return;
    const result = await pool.query(
      `SELECT id, canonical_url AS "canonicalUrl", hosting_platform AS "hostingPlatform",
              repository_name AS "repositoryName", immutable_revision AS "immutableRevision",
              source_sha256 AS "sourceSha256", license_spdx AS "licenseSpdx",
              license_review_status AS "licenseReviewStatus", security_review_status AS "securityReviewStatus",
              archived, attribution_required AS "attributionRequired", created_at AS "createdAt", updated_at AS "updatedAt"
       FROM upstream_sources WHERE project_id=$1 ORDER BY updated_at DESC LIMIT 100`,
      [projectId]
    );
    return { items: result.rows };
  });
  app.post("/v1/projects/:projectId/capability-sources", { preHandler: authenticate }, async (request, reply) => {
    const projectId = (request.params as Params).projectId;
    if (!validProjectId(projectId)) return error(reply, 400, "VALIDATION_ERROR", "A valid projectId is required");
    const parsed = upstreamSourceManifestSchema.safeParse(request.body);
    if (!parsed.success) return error(reply, 400, "VALIDATION_ERROR", "Invalid upstream source manifest");
    const access = await projectRole(request, reply, projectId);
    if (!access) return;
    const source = parsed.data;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const lockedRole = await lockProjectMembership(client, projectId, access.subjectId);
      if (!lockedRole) { await client.query("ROLLBACK"); return error(reply, 404, "NOT_FOUND", "Project not found"); }
      if (!["owner", "admin", "member"].includes(lockedRole)) { await client.query("ROLLBACK"); return error(reply, 403, "FORBIDDEN", "Insufficient project permissions"); }
      const inserted = await client.query(
        `INSERT INTO upstream_sources
          (id, project_id, canonical_url, hosting_platform, repository_name, immutable_revision,
           release_tag, source_sha256, license_spdx, license_text_sha256,
           license_review_status, security_review_status, archived, attribution_required, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending','pending',$11,$12,$13)
         ON CONFLICT (project_id, canonical_url, immutable_revision) DO NOTHING
         RETURNING id, canonical_url AS "canonicalUrl", repository_name AS "repositoryName",
                   immutable_revision AS "immutableRevision", license_review_status AS "licenseReviewStatus",
                   security_review_status AS "securityReviewStatus", created_at AS "createdAt"`,
        [randomUUID(), projectId, source.canonicalUrl, source.hostingPlatform, source.repositoryName,
          source.immutableRevision, source.releaseTag ?? null, source.sourceSha256 ?? null,
          source.licenseSpdx ?? null, source.licenseTextSha256 ?? null, source.archived,
          source.attributionRequired, access.subjectId]
      );
      let row = inserted.rows[0];
      if (!row) {
        const existing = await client.query(
          `SELECT id, canonical_url AS "canonicalUrl", repository_name AS "repositoryName",
                  immutable_revision AS "immutableRevision", license_review_status AS "licenseReviewStatus",
                  security_review_status AS "securityReviewStatus", created_at AS "createdAt"
           FROM upstream_sources WHERE project_id=$1 AND canonical_url=$2 AND immutable_revision=$3`,
          [projectId, source.canonicalUrl, source.immutableRevision]
        );
        row = existing.rows[0];
      } else {
        await appendAuditEventInTransaction(client, {
          projectId, actorSubjectId: access.subjectId, eventType: "capability_source.registered",
          correlationId: request.id, resourceType: "upstream_source", resourceId: row.id,
          payload: { canonicalUrl: source.canonicalUrl, immutableRevision: source.immutableRevision, licenseStatus: "pending", securityStatus: "pending" }
        });
      }
      await client.query("COMMIT");
      return reply.code(inserted.rowCount === 1 ? 201 : 200).send(row);
    } catch (cause) {
      try { await client.query("ROLLBACK"); } catch { /* transaction already aborted */ }
      throw cause;
    } finally {
      client.release();
    }
  });

  app.post("/v1/projects/:projectId/capability-packs", { preHandler: authenticate }, async (request, reply) => {
    const projectId = (request.params as Params).projectId;
    if (!validProjectId(projectId)) return error(reply, 400, "VALIDATION_ERROR", "A valid projectId is required");
    const parsed = capabilityPackManifestSchema.safeParse(request.body);
    if (!parsed.success) return error(reply, 400, "VALIDATION_ERROR", "Invalid capability pack manifest");
    const access = await projectRole(request, reply, projectId);
    if (!access) return;
    const pack = parsed.data;
    if (pack.lifecycleStatus !== "discovered" && !(pack.integrationMode === "rejected" && pack.lifecycleStatus === "blocked")) {
      return error(reply, 400, "INVALID_INITIAL_STATE", "New capability packs must begin as discovered; rejected packs must begin blocked");
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const lockedRole = await lockProjectMembership(client, projectId, access.subjectId);
      if (!lockedRole) { await client.query("ROLLBACK"); return error(reply, 404, "NOT_FOUND", "Project not found"); }
      if (!["owner", "admin", "member"].includes(lockedRole)) { await client.query("ROLLBACK"); return error(reply, 403, "FORBIDDEN", "Insufficient project permissions"); }
      const id = randomUUID();
      const inserted = await client.query(
        `INSERT INTO capability_packs
          (id, project_id, capability_id, name, domain, description, semantic_version,
           integration_mode, lifecycle_status, dependency_ids, supported_architectures,
           required_scopes, network_policy, sandbox_required, known_limitations, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13,$14,$15::jsonb,$16)
         RETURNING id, capability_id AS "capabilityId", name, lifecycle_status AS "lifecycleStatus", created_at AS "createdAt"`,
        [id, projectId, pack.capabilityId, pack.name, pack.domain, pack.description, pack.version,
          pack.integrationMode, pack.lifecycleStatus, JSON.stringify(pack.dependencyIds),
          JSON.stringify(pack.supportedArchitectures), JSON.stringify(pack.requiredScopes),
          pack.networkPolicy, pack.sandboxRequired, JSON.stringify(pack.knownLimitations), access.subjectId]
      );
      for (const source of pack.sources) {
        const found = await client.query(
          "SELECT id FROM upstream_sources WHERE project_id=$1 AND canonical_url=$2 AND immutable_revision=$3",
          [projectId, source.canonicalUrl, source.immutableRevision]
        );
        if (found.rowCount !== 1) {
          await client.query("ROLLBACK");
          return error(reply, 400, "SOURCE_NOT_REGISTERED", "Register every exact upstream source revision before creating a capability pack");
        }
        await client.query(
          "INSERT INTO capability_pack_sources (project_id, capability_pack_id, upstream_source_id, source_role) VALUES ($1,$2,$3,$4)",
          [projectId, id, found.rows[0].id, "primary"]
        );
      }
      await appendAuditEventInTransaction(client, {
        projectId, actorSubjectId: access.subjectId, eventType: "capability_pack.registered",
        correlationId: request.id, resourceType: "capability_pack", resourceId: id,
        payload: { capabilityId: pack.capabilityId, domain: pack.domain, integrationMode: pack.integrationMode, lifecycleStatus: pack.lifecycleStatus, sourceCount: pack.sources.length }
      });
      await client.query("COMMIT");
      return reply.code(201).send(inserted.rows[0]);
    } catch (cause) {
      try { await client.query("ROLLBACK"); } catch { /* transaction already aborted */ }
      if ((cause as { code?: string }).code === "23505") return error(reply, 409, "CAPABILITY_EXISTS", "A capability with this identifier already exists in the project");
      throw cause;
    } finally {
      client.release();
    }
  });

  app.post("/v1/projects/:projectId/capability-sources/:sourceId/review", { preHandler: authenticate }, async (request, reply) => {
    const params = request.params as Params;
    if (!validProjectId(params.projectId) || !validProjectId(params.sourceId)) return error(reply, 400, "VALIDATION_ERROR", "Valid projectId and sourceId are required");
    const schema = z.object({
      licenseReviewStatus: z.enum(["approved", "restricted", "rejected", "unknown"]),
      securityReviewStatus: z.enum(["approved", "findings", "blocked"]),
      licenseSpdx: z.string().trim().min(1).max(120).optional(),
      licenseTextSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
      sourceSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
      reviewNote: z.string().trim().min(1).max(1000)
    }).strict();
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return error(reply, 400, "VALIDATION_ERROR", "Invalid source review payload");
    if (!isHuman(request)) return error(reply, 403, "HUMAN_REVIEW_REQUIRED", "Only a human principal may review source licensing and security");
    const access = await projectRole(request, reply, params.projectId);
    if (!access) return;
    if (!["owner", "admin"].includes(access.role)) return error(reply, 403, "FORBIDDEN", "Source reviews require project owner or admin");
    if (parsed.data.licenseReviewStatus === "approved" && (!parsed.data.licenseSpdx || !parsed.data.licenseTextSha256)) {
      return error(reply, 400, "LICENSE_EVIDENCE_REQUIRED", "License approval requires an SPDX identifier and license text SHA-256");
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const lockedRole = await lockProjectMembership(client, params.projectId, access.subjectId);
      if (!lockedRole) { await client.query("ROLLBACK"); return error(reply, 404, "NOT_FOUND", "Project not found"); }
      if (!["owner", "admin"].includes(lockedRole)) { await client.query("ROLLBACK"); return error(reply, 403, "FORBIDDEN", "Source reviews require project owner or admin"); }
      const updated = await client.query(
        `UPDATE upstream_sources SET license_review_status=$3, security_review_status=$4,
           license_spdx=COALESCE($5,license_spdx), license_text_sha256=COALESCE($6,license_text_sha256),
           source_sha256=COALESCE($7,source_sha256), updated_at=now()
         WHERE id=$1 AND project_id=$2
         RETURNING id, canonical_url AS "canonicalUrl", license_review_status AS "licenseReviewStatus",
                   security_review_status AS "securityReviewStatus", updated_at AS "updatedAt"`,
        [params.sourceId, params.projectId, parsed.data.licenseReviewStatus, parsed.data.securityReviewStatus,
          parsed.data.licenseSpdx ?? null, parsed.data.licenseTextSha256 ?? null, parsed.data.sourceSha256 ?? null]
      );
      if (updated.rowCount !== 1) {
        await client.query("ROLLBACK");
        return error(reply, 404, "NOT_FOUND", "Upstream source not found");
      }
      await appendAuditEventInTransaction(client, {
        projectId: params.projectId, actorSubjectId: access.subjectId, eventType: "capability_source.reviewed",
        correlationId: request.id, resourceType: "upstream_source", resourceId: params.sourceId,
        payload: { licenseReviewStatus: parsed.data.licenseReviewStatus, securityReviewStatus: parsed.data.securityReviewStatus, reviewNoteDigest: createHash("sha256").update(parsed.data.reviewNote).digest("hex") }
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

  app.post("/v1/projects/:projectId/capabilities/:capabilityId/review", { preHandler: authenticate }, async (request, reply) => {
    const params = request.params as Params;
    if (!validProjectId(params.projectId) || !params.capabilityId || params.capabilityId.length > 120) return error(reply, 400, "VALIDATION_ERROR", "Valid projectId and capabilityId are required");
    const schema = z.object({
      targetStatus: sourceIntakeStatusSchema,
      reviewNote: z.string().trim().min(1).max(1000)
    }).strict();
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return error(reply, 400, "VALIDATION_ERROR", "Invalid capability review payload");
    if (!isHuman(request)) return error(reply, 403, "HUMAN_REVIEW_REQUIRED", "Only a human principal may promote a capability lifecycle state");
    const access = await projectRole(request, reply, params.projectId);
    if (!access) return;
    if (!["owner", "admin"].includes(access.role)) return error(reply, 403, "FORBIDDEN", "Capability lifecycle reviews require project owner or admin");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const lockedRole = await lockProjectMembership(client, params.projectId, access.subjectId);
      if (!lockedRole) { await client.query("ROLLBACK"); return error(reply, 404, "NOT_FOUND", "Project not found"); }
      if (!["owner", "admin"].includes(lockedRole)) { await client.query("ROLLBACK"); return error(reply, 403, "FORBIDDEN", "Capability lifecycle reviews require project owner or admin"); }
      const selected = await client.query(
        `SELECT id, capability_id, lifecycle_status, integration_mode, sbom_sha256
         FROM capability_packs WHERE project_id=$1 AND capability_id=$2 FOR UPDATE`,
        [params.projectId, params.capabilityId]
      );
      if (selected.rowCount !== 1) {
        await client.query("ROLLBACK");
        return error(reply, 404, "NOT_FOUND", "Capability pack not found");
      }
      const current = selected.rows[0];
      const target = parsed.data.targetStatus;
      if (!transitions[current.lifecycle_status]?.includes(target)) {
        await client.query("ROLLBACK");
        return error(reply, 409, "INVALID_LIFECYCLE_TRANSITION", "The requested capability lifecycle transition is not permitted");
      }
      const sources = await client.query(
        `SELECT us.license_review_status, us.security_review_status
         FROM capability_pack_sources cps JOIN upstream_sources us ON us.id=cps.upstream_source_id
         WHERE cps.capability_pack_id=$1`,
        [current.id]
      );
      if (["approved_for_integration", "integrated_unverified", "verified", "production_eligible"].includes(target) &&
          (sources.rowCount === 0 || sources.rows.some((s: { license_review_status: string; security_review_status: string }) => s.license_review_status !== "approved" || s.security_review_status !== "approved"))) {
        await client.query("ROLLBACK");
        return error(reply, 409, "SOURCE_REVIEW_INCOMPLETE", "Every upstream source must pass license and security review before integration approval");
      }
      if (["sandbox_evaluated", "verified", "production_eligible"].includes(target)) {
        const tests = await client.query(
          "SELECT 1 FROM capability_evidence WHERE capability_pack_id=$1 AND evidence_type='test' AND outcome='passed' LIMIT 1",
          [current.id]
        );
        if (tests.rowCount === 0 || (["verified", "production_eligible"].includes(target) && !current.sbom_sha256)) {
          await client.query("ROLLBACK");
          return error(reply, 409, "VERIFICATION_EVIDENCE_REQUIRED", "Sandbox evaluation requires passing test evidence; verification and production eligibility also require an SBOM hash");
        }
      }
      const updated = await client.query(
        "UPDATE capability_packs SET lifecycle_status=$3, updated_at=now() WHERE id=$1 AND project_id=$2 RETURNING capability_id AS \"capabilityId\", lifecycle_status AS \"lifecycleStatus\", updated_at AS \"updatedAt\"",
        [current.id, params.projectId, target]
      );
      await appendAuditEventInTransaction(client, {
        projectId: params.projectId, actorSubjectId: access.subjectId, eventType: "capability_pack.lifecycle_changed",
        correlationId: request.id, resourceType: "capability_pack", resourceId: current.id,
        payload: { capabilityId: params.capabilityId, previousStatus: current.lifecycle_status, targetStatus: target, reviewNoteDigest: createHash("sha256").update(parsed.data.reviewNote).digest("hex") }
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
