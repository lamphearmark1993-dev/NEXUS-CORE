import Fastify from "fastify";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { config } from "./config.js";
import { authenticate } from "./auth.js";
import { checkDatabase, pool } from "./db.js";
import { appendAuditEventInTransaction, verifyProjectAuditChain } from "./audit/audit.js";
import { digestApprovalAction, digestApprovalRequest, normalizeApprovalSummary } from "./approvals/approval-digest.js";
import { simulateQuantumCircuit, type QuantumGate } from "./quantum/simulator.js";
import { creativeBriefSchema, creativeJobRequestSchema } from "./creative/contracts.js";
import { capabilityRoutes } from "./capabilities/routes.js";
import { torDirectoryRoutes } from "./tor/routes.js";
import { vpnControlRoutes } from "./networking/routes.js";
import { pluginRoutes } from "./plugins/routes.js";
import { mcpRegistryRoutes } from "./plugins/registry-routes.js";

export function buildServer() {
  const app = Fastify({
    logger: { level: config.logLevel, redact: ["req.headers.authorization", "req.headers.cookie"] },
    bodyLimit: 1_048_576,
    requestTimeout: 15_000
  });

  app.decorateRequest("authenticatedSubject", null);
  app.register(helmet);
  app.register(rateLimit, { max: 100, timeWindow: "1 minute" });
  app.register(capabilityRoutes);
  app.register(torDirectoryRoutes);
  app.register(vpnControlRoutes);
  app.register(pluginRoutes);
  app.register(mcpRegistryRoutes);

  app.get("/health/live", async () => ({ status: "ok" }));

  app.get("/health/ready", async (_request, reply) => {
    const databaseReady = await checkDatabase();
    if (!databaseReady) {
      return reply.code(503).send({ status: "not_ready", dependencies: { database: "unavailable" } });
    }
    return { status: "ready", dependencies: { database: "available" } };
  });

  app.get("/v1/me", { preHandler: authenticate }, async (request) => ({
    subjectId: request.authenticatedSubject!.subjectId
  }));

  app.get("/v1/projects", { preHandler: authenticate }, async (request) => {
    const subjectId = request.authenticatedSubject!.subjectId;
    const result = await pool.query(
      `SELECT p.id, p.slug, p.name, p.status
       FROM projects p
       INNER JOIN project_memberships pm ON pm.project_id = p.id
       WHERE pm.subject_id = $1 AND pm.status = 'active' AND p.status = 'active'
       ORDER BY p.name ASC
       LIMIT 100`,
      [subjectId]
    );
    return { items: result.rows };
  });


  app.get("/v1/projects/:projectId/work-items", { preHandler: authenticate }, async (request, reply) => {
    const params = request.params as { projectId?: string };
    const projectId = params.projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }

    const subjectId = request.authenticatedSubject!.subjectId;
    const result = await pool.query(
      `SELECT wi.id, wi.project_id AS "projectId", wi.title, wi.description, wi.status,
              wi.assigned_subject_id AS "assignedSubjectId", wi.created_by AS "createdBy",
              wi.created_at AS "createdAt", wi.updated_at AS "updatedAt"
       FROM work_items wi
       INNER JOIN project_memberships pm ON pm.project_id = wi.project_id
       WHERE wi.project_id = $1 AND pm.subject_id = $2 AND pm.status = 'active'
       ORDER BY wi.created_at DESC
       LIMIT 100`,
      [projectId, subjectId]
    );
    return { items: result.rows };
  });


  app.post("/v1/projects/:projectId/work-items", { preHandler: authenticate }, async (request, reply) => {
    const params = request.params as { projectId?: string };
    const projectId = params.projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }

    const idempotencyKey = request.headers["idempotency-key"];
    if (typeof idempotencyKey !== "string" || idempotencyKey.length < 16 || idempotencyKey.length > 128) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Idempotency-Key header must contain 16 to 128 characters" } });
    }

    const inputSchema = z.object({
      title: z.string().trim().min(1).max(200),
      description: z.string().max(10_000).optional()
    }).strict();
    const parsed = inputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Invalid work item payload" } });
    }

    const subjectId = request.authenticatedSubject!.subjectId;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const membership = await client.query(
        `SELECT role FROM project_memberships
         WHERE project_id = $1 AND subject_id = $2 AND status = 'active'
         LIMIT 1`,
        [projectId, subjectId]
      );
      if (membership.rowCount === 0) {
        await client.query("ROLLBACK");
        return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Project not found" } });
      }
      if (!["owner", "admin", "member"].includes(membership.rows[0].role)) {
        await client.query("ROLLBACK");
        return reply.code(403).send({ error: { code: "FORBIDDEN", message: "Insufficient project permissions" } });
      }

      const requestDigest = createHash("sha256").update(JSON.stringify(parsed.data)).digest("hex");
      const inserted = await client.query(
        `INSERT INTO work_items
           (id, project_id, title, description, status, created_by, idempotency_key, request_digest)
         VALUES ($1, $2, $3, $4, 'queued', $5, $6, $7)
         ON CONFLICT (project_id, created_by, idempotency_key) DO NOTHING
         RETURNING id, project_id AS "projectId", title, description, status,
                   created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"`,
        [randomUUID(), projectId, parsed.data.title, parsed.data.description ?? null, subjectId, idempotencyKey, requestDigest]
      );

      if (inserted.rowCount === 1) {
        const workItem = inserted.rows[0];
        await appendAuditEventInTransaction(client, {
          projectId,
          actorSubjectId: subjectId,
          eventType: "work_item.created",
          correlationId: request.id,
          resourceType: "work_item",
          resourceId: workItem.id,
          payload: { workItemId: workItem.id, status: workItem.status, requestDigest }
        });
        await client.query("COMMIT");
        return reply.code(201).send(workItem);
      }

      const existing = await client.query(
        `SELECT id, project_id AS "projectId", title, description, status,
                created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt",
                request_digest AS "requestDigest"
         FROM work_items
         WHERE project_id = $1 AND created_by = $2 AND idempotency_key = $3
         LIMIT 1`,
        [projectId, subjectId, idempotencyKey]
      );
      if (existing.rowCount !== 1 || existing.rows[0].requestDigest !== requestDigest) {
        await client.query("ROLLBACK");
        return reply.code(409).send({ error: { code: "IDEMPOTENCY_CONFLICT", message: "Idempotency key was already used with a different request" } });
      }
      const { requestDigest: _digest, ...workItem } = existing.rows[0];
      await client.query("COMMIT");
      return reply.code(200).send(workItem);
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { /* connection may already be aborted */ }
      throw error;
    } finally {
      client.release();
    }
  });



  app.post("/v1/projects/:projectId/creative/briefs", { preHandler: authenticate }, async (request, reply) => {
    const projectId = (request.params as { projectId?: string }).projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }
    const parsed = creativeBriefSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Invalid creative brief" } });
    const subjectId = request.authenticatedSubject!.subjectId;
    const brief = parsed.data;
    const briefDigest = createHash("sha256").update(JSON.stringify(brief)).digest("hex");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const membership = await client.query(
        "SELECT role FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' LIMIT 1",
        [projectId, subjectId]
      );
      if (membership.rowCount === 0) {
        await client.query("ROLLBACK");
        return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Project not found" } });
      }
      if (!["owner", "admin", "member"].includes(membership.rows[0].role)) {
        await client.query("ROLLBACK");
        return reply.code(403).send({ error: { code: "FORBIDDEN", message: "Insufficient project permissions" } });
      }
      const id = randomUUID();
      const inserted = await client.query(
        `INSERT INTO creative_briefs (id, project_id, created_by, title, brief, brief_digest)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6)
         RETURNING id, project_id AS "projectId", title, brief, brief_digest AS "briefDigest",
                   version, created_at AS "createdAt", updated_at AS "updatedAt"`,
        [id, projectId, subjectId, brief.title, JSON.stringify(brief), briefDigest]
      );
      await appendAuditEventInTransaction(client, {
        projectId, actorSubjectId: subjectId, eventType: "creative_brief.created",
        correlationId: request.id, resourceType: "creative_brief", resourceId: id,
        payload: { title: brief.title, briefDigest, engine: brief.engine ?? null }
      });
      await client.query("COMMIT");
      return reply.code(201).send(inserted.rows[0]);
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { /* transaction may already be aborted */ }
      throw error;
    } finally {
      client.release();
    }
  });

  app.get("/v1/projects/:projectId/creative/briefs", { preHandler: authenticate }, async (request, reply) => {
    const projectId = (request.params as { projectId?: string }).projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }
    const subjectId = request.authenticatedSubject!.subjectId;
    const membership = await pool.query(
      "SELECT 1 FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' LIMIT 1",
      [projectId, subjectId]
    );
    if (membership.rowCount === 0) return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Project not found" } });
    const result = await pool.query(
      `SELECT id, project_id AS "projectId", title, brief, brief_digest AS "briefDigest",
              version, created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"
       FROM creative_briefs WHERE project_id=$1 ORDER BY created_at DESC LIMIT 100`,
      [projectId]
    );
    return { items: result.rows };
  });

  app.post("/v1/projects/:projectId/creative/jobs", {
    preHandler: authenticate,
    config: { rateLimit: { max: 20, timeWindow: "1 minute" } }
  }, async (request, reply) => {
    const projectId = (request.params as { projectId?: string }).projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }
    const idempotencyKey = request.headers["idempotency-key"];
    if (typeof idempotencyKey !== "string" || idempotencyKey.length < 16 || idempotencyKey.length > 128) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Idempotency-Key header must contain 16 to 128 characters" } });
    }
    const parsed = creativeJobRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Invalid creative job request" } });
    const input = parsed.data;
    const subjectId = request.authenticatedSubject!.subjectId;
    const requestDigest = createHash("sha256").update(JSON.stringify(input)).digest("hex");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const membership = await client.query(
        "SELECT role FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' FOR SHARE",
        [projectId, subjectId]
      );
      if (membership.rowCount === 0) {
        await client.query("ROLLBACK");
        return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Project not found" } });
      }
      if (!["owner", "admin", "member"].includes(membership.rows[0].role)) {
        await client.query("ROLLBACK");
        return reply.code(403).send({ error: { code: "FORBIDDEN", message: "Insufficient project permissions" } });
      }
      if (input.briefId) {
        const brief = await client.query(
          "SELECT id FROM creative_briefs WHERE id=$1 AND project_id=$2 LIMIT 1",
          [input.briefId, projectId]
        );
        if (brief.rowCount !== 1) {
          await client.query("ROLLBACK");
          return reply.code(404).send({ error: { code: "BRIEF_NOT_FOUND", message: "Creative brief not found in this project" } });
        }
      }
      const id = randomUUID();
      const inserted = await client.query(
        `INSERT INTO creative_jobs
         (id, project_id, brief_id, created_by, job_type, status, priority, input,
          idempotency_key, request_digest, max_attempts)
         VALUES ($1,$2,$3,$4,$5,'queued',$6,$7::jsonb,$8,$9,$10)
         ON CONFLICT (project_id,created_by,idempotency_key) DO NOTHING
         RETURNING id, project_id AS "projectId", brief_id AS "briefId", job_type AS "jobType",
                   status, priority, input, attempt_count AS "attemptCount",
                   max_attempts AS "maxAttempts", created_at AS "createdAt"`,
        [id, projectId, input.briefId ?? null, subjectId, input.jobType, input.priority,
          JSON.stringify(input.input), idempotencyKey, requestDigest, input.maxAttempts]
      );
      if (inserted.rowCount === 0) {
        const existing = await client.query(
          `SELECT id, project_id AS "projectId", brief_id AS "briefId", job_type AS "jobType",
                  status, priority, input, attempt_count AS "attemptCount",
                  max_attempts AS "maxAttempts", created_at AS "createdAt", request_digest AS "requestDigest"
           FROM creative_jobs WHERE project_id=$1 AND created_by=$2 AND idempotency_key=$3 LIMIT 1`,
          [projectId, subjectId, idempotencyKey]
        );
        if (existing.rowCount !== 1 || existing.rows[0].requestDigest !== requestDigest) {
          await client.query("ROLLBACK");
          return reply.code(409).send({ error: { code: "IDEMPOTENCY_CONFLICT", message: "Idempotency key was used for a different creative job" } });
        }
        const { requestDigest: _digest, ...job } = existing.rows[0];
        await client.query("COMMIT");
        return reply.code(200).send(job);
      }
      const job = inserted.rows[0];
      await appendAuditEventInTransaction(client, {
        projectId, actorSubjectId: subjectId, eventType: "creative_job.queued",
        correlationId: request.id, resourceType: "creative_job", resourceId: id,
        payload: { jobType: input.jobType, briefId: input.briefId ?? null, requestDigest, status: "queued" }
      });
      await client.query("COMMIT");
      return reply.code(202).send(job);
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { /* transaction may already be aborted */ }
      throw error;
    } finally {
      client.release();
    }
  });

  app.get("/v1/projects/:projectId/creative/jobs", { preHandler: authenticate }, async (request, reply) => {
    const projectId = (request.params as { projectId?: string }).projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }
    const subjectId = request.authenticatedSubject!.subjectId;
    const membership = await pool.query(
      "SELECT 1 FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' LIMIT 1",
      [projectId, subjectId]
    );
    if (membership.rowCount === 0) return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Project not found" } });
    const result = await pool.query(
      `SELECT id, project_id AS "projectId", brief_id AS "briefId", job_type AS "jobType",
              status, priority, input, result, error_summary AS "errorSummary",
              attempt_count AS "attemptCount", max_attempts AS "maxAttempts",
              created_at AS "createdAt", started_at AS "startedAt", finished_at AS "finishedAt"
       FROM creative_jobs WHERE project_id=$1 ORDER BY created_at DESC LIMIT 100`,
      [projectId]
    );
    return { items: result.rows };
  });

  app.get("/v1/projects/:projectId/creative/jobs/:jobId", { preHandler: authenticate }, async (request, reply) => {
    const params = request.params as { projectId?: string; jobId?: string };
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!params.projectId || !uuidPattern.test(params.projectId) || !params.jobId || !uuidPattern.test(params.jobId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Valid projectId and jobId are required" } });
    }
    const subjectId = request.authenticatedSubject!.subjectId;
    const result = await pool.query(
      `SELECT cj.id, cj.project_id AS "projectId", cj.brief_id AS "briefId",
              cj.job_type AS "jobType", cj.status, cj.priority, cj.input, cj.result,
              cj.error_summary AS "errorSummary", cj.attempt_count AS "attemptCount",
              cj.max_attempts AS "maxAttempts", cj.created_at AS "createdAt",
              cj.started_at AS "startedAt", cj.finished_at AS "finishedAt"
       FROM creative_jobs cj
       INNER JOIN project_memberships pm ON pm.project_id=cj.project_id
       WHERE cj.project_id=$1 AND cj.id=$2 AND pm.subject_id=$3 AND pm.status='active'
       LIMIT 1`,
      [params.projectId, params.jobId, subjectId]
    );
    if (result.rowCount !== 1) return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Creative job not found" } });
    return result.rows[0];
  });

  app.get("/v1/projects/:projectId/compute-environments", { preHandler: authenticate }, async (request, reply) => {
    const projectId = (request.params as { projectId?: string }).projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }
    const subjectId = request.authenticatedSubject!.subjectId;
    const membership = await pool.query(
      "SELECT 1 FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' LIMIT 1",
      [projectId, subjectId]
    );
    if (membership.rowCount === 0) return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Workspace not found" } });
    const result = await pool.query(
      `SELECT id, project_id AS "projectId", name, kind, profile, specification, state,
              generated_by AS "generatedBy", created_at AS "createdAt", updated_at AS "updatedAt"
       FROM compute_environments WHERE project_id=$1 ORDER BY created_at DESC LIMIT 100`,
      [projectId]
    );
    return { items: result.rows };
  });

  app.post("/v1/projects/:projectId/compute-environments", {
    preHandler: authenticate,
    config: { rateLimit: { max: 10, timeWindow: "1 minute" } }
  }, async (request, reply) => {
    const projectId = (request.params as { projectId?: string }).projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }
    const idempotencyKey = request.headers["idempotency-key"];
    if (typeof idempotencyKey !== "string" || idempotencyKey.length < 16 || idempotencyKey.length > 128) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Idempotency-Key header must contain 16 to 128 characters" } });
    }
    const schema = z.object({
      name: z.string().trim().min(1).max(100),
      kind: z.enum(["general_virtual", "quantum_simulator"]),
      profile: z.enum(["starter", "standard", "compute", "quantum-lab", "custom"]),
      vcpu: z.number().int().min(1).max(32).optional(),
      memoryGiB: z.number().int().min(1).max(128).optional(),
      storageGiB: z.number().int().min(10).max(2000).optional(),
      maxQubits: z.number().int().min(1).max(20).optional()
    }).strict();
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Invalid virtual computer specification" } });

    const presets = {
      starter: { vcpu: 2, memoryGiB: 4, storageGiB: 40 },
      standard: { vcpu: 4, memoryGiB: 8, storageGiB: 100 },
      compute: { vcpu: 8, memoryGiB: 32, storageGiB: 250 },
      "quantum-lab": { vcpu: 4, memoryGiB: 16, storageGiB: 100 }
    } as const;
    const input = parsed.data;
    const preset = input.profile === "custom" ? null : presets[input.profile];
    if (input.profile === "custom" && (input.vcpu === undefined || input.memoryGiB === undefined || input.storageGiB === undefined)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Custom profiles require vcpu, memoryGiB, and storageGiB" } });
    }
    if (preset && (input.vcpu !== undefined || input.memoryGiB !== undefined || input.storageGiB !== undefined)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Preset profiles cannot override resource values" } });
    }
    if (input.kind === "quantum_simulator" && !["quantum-lab", "custom"].includes(input.profile)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Quantum simulator environments require the quantum-lab or custom profile" } });
    }
    if (input.kind === "general_virtual" && input.maxQubits !== undefined) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "maxQubits is only valid for quantum_simulator environments" } });
    }
    const resources = preset ?? { vcpu: input.vcpu!, memoryGiB: input.memoryGiB!, storageGiB: input.storageGiB! };
    const specification = {
      vcpu: resources.vcpu,
      memoryGiB: resources.memoryGiB,
      storageGiB: resources.storageGiB,
      quantum: input.kind === "quantum_simulator" ? { simulator: "nexus-state-vector-v1", maxQubits: input.maxQubits ?? 20 } : null,
      provisioning: "manifest-only"
    };
    const requestDigest = createHash("sha256").update(JSON.stringify({ name: input.name, kind: input.kind, profile: input.profile, specification })).digest("hex");
    const subjectId = request.authenticatedSubject!.subjectId;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const membership = await client.query(
        "SELECT role FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' FOR SHARE",
        [projectId, subjectId]
      );
      if (membership.rowCount === 0) {
        await client.query("ROLLBACK");
        return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Workspace not found" } });
      }
      if (!["owner", "admin", "member"].includes(membership.rows[0].role)) {
        await client.query("ROLLBACK");
        return reply.code(403).send({ error: { code: "FORBIDDEN", message: "Insufficient workspace permissions" } });
      }
      const inserted = await client.query(
        `INSERT INTO compute_environments
         (id, project_id, name, kind, profile, specification, state, generated_by, idempotency_key, request_digest)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,'configured',$7,$8,$9)
         ON CONFLICT (project_id,generated_by,idempotency_key) DO NOTHING
         RETURNING id, project_id AS "projectId", name, kind, profile, specification, state,
                   generated_by AS "generatedBy", created_at AS "createdAt"`,
        [randomUUID(), projectId, input.name, input.kind, input.profile, JSON.stringify(specification), subjectId, idempotencyKey, requestDigest]
      );
      if (inserted.rowCount === 0) {
        const existing = await client.query(
          `SELECT id, project_id AS "projectId", name, kind, profile, specification, state,
                  generated_by AS "generatedBy", created_at AS "createdAt", request_digest AS "requestDigest"
           FROM compute_environments WHERE project_id=$1 AND generated_by=$2 AND idempotency_key=$3 LIMIT 1`,
          [projectId, subjectId, idempotencyKey]
        );
        if (existing.rowCount !== 1 || existing.rows[0].requestDigest !== requestDigest) {
          await client.query("ROLLBACK");
          return reply.code(409).send({ error: { code: "IDEMPOTENCY_CONFLICT", message: "Idempotency key was used for a different virtual computer specification" } });
        }
        const { requestDigest: _digest, ...environment } = existing.rows[0];
        await client.query("COMMIT");
        return reply.code(200).send(environment);
      }
      const environment = inserted.rows[0];
      await appendAuditEventInTransaction(client, {
        projectId, actorSubjectId: subjectId, eventType: "compute_environment.generated",
        correlationId: request.id, resourceType: "compute_environment", resourceId: environment.id,
        payload: { kind: input.kind, profile: input.profile, specification, state: "configured" }
      });
      await client.query("COMMIT");
      return reply.code(201).send(environment);
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { /* transaction may already be aborted */ }
      throw error;
    } finally {
      client.release();
    }
  });


  app.get("/v1/projects/:projectId/quantum/simulations", { preHandler: authenticate }, async (request, reply) => {
    const projectId = (request.params as { projectId?: string }).projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }
    const subjectId = request.authenticatedSubject!.subjectId;
    const membership = await pool.query(
      "SELECT 1 FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' LIMIT 1",
      [projectId, subjectId]
    );
    if (membership.rowCount === 0) return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Workspace not found" } });
    const result = await pool.query(
      `SELECT id, project_id AS "projectId", compute_environment_id AS "computeEnvironmentId",
              qubits, gate_count AS "gateCount", shots, circuit_digest AS "circuitDigest",
              result_summary AS "result", created_at AS "createdAt"
       FROM quantum_simulations WHERE project_id=$1 ORDER BY created_at DESC LIMIT 50`,
      [projectId]
    );
    return { items: result.rows };
  });

  app.post("/v1/projects/:projectId/quantum/simulations", {
    preHandler: authenticate,
    config: { rateLimit: { max: 5, timeWindow: "1 minute" } }
  }, async (request, reply) => {
    const projectId = (request.params as { projectId?: string }).projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }
    const gateSchemas = [
      z.object({ gate: z.literal("H"), target: z.number().int() }).strict(),
      z.object({ gate: z.literal("X"), target: z.number().int() }).strict(),
      z.object({ gate: z.literal("Y"), target: z.number().int() }).strict(),
      z.object({ gate: z.literal("Z"), target: z.number().int() }).strict(),
      z.object({ gate: z.literal("S"), target: z.number().int() }).strict(),
      z.object({ gate: z.literal("T"), target: z.number().int() }).strict(),
      z.object({ gate: z.literal("RX"), target: z.number().int(), angle: z.number().finite() }).strict(),
      z.object({ gate: z.literal("RY"), target: z.number().int(), angle: z.number().finite() }).strict(),
      z.object({ gate: z.literal("RZ"), target: z.number().int(), angle: z.number().finite() }).strict(),
      z.object({ gate: z.literal("CNOT"), control: z.number().int(), target: z.number().int() }).strict(),
      z.object({ gate: z.literal("CZ"), control: z.number().int(), target: z.number().int() }).strict(),
      z.object({ gate: z.literal("SWAP"), control: z.number().int(), target: z.number().int() }).strict()
    ] as const;
    const schema = z.object({
      qubits: z.number().int().min(1).max(20),
      computeEnvironmentId: z.string().uuid().optional(),
      gates: z.array(z.discriminatedUnion("gate", gateSchemas)).max(64),
      shots: z.number().int().min(1).max(10_000).optional()
    }).strict();
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Invalid quantum circuit or resource limits exceeded" } });

    const subjectId = request.authenticatedSubject!.subjectId;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const membership = await client.query(
        "SELECT 1 FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' FOR SHARE",
        [projectId, subjectId]
      );
      if (membership.rowCount === 0) {
        await client.query("ROLLBACK");
        return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Workspace not found" } });
      }
      let computeEnvironmentId: string | null = null;
      if (parsed.data.computeEnvironmentId) {
        const environment = await client.query(
          "SELECT kind, specification FROM compute_environments WHERE id=$1 AND project_id=$2 LIMIT 1",
          [parsed.data.computeEnvironmentId, projectId]
        );
        if (environment.rowCount !== 1 || environment.rows[0].kind !== "quantum_simulator") {
          await client.query("ROLLBACK");
          return reply.code(404).send({ error: { code: "QUANTUM_ENVIRONMENT_NOT_FOUND", message: "Quantum simulator environment not found in this workspace" } });
        }
        const capacity = environment.rows[0].specification?.quantum?.maxQubits;
        if (!Number.isInteger(capacity) || parsed.data.qubits > capacity) {
          await client.query("ROLLBACK");
          return reply.code(400).send({ error: { code: "QUBIT_CAPACITY_EXCEEDED", message: "Circuit exceeds this virtual quantum computer's configured qubit capacity" } });
        }
        computeEnvironmentId = parsed.data.computeEnvironmentId;
      }
      let result;
      try {
        result = simulateQuantumCircuit({ qubits: parsed.data.qubits, gates: parsed.data.gates as QuantumGate[], ...(parsed.data.shots === undefined ? {} : { shots: parsed.data.shots }) });
      } catch (error) {
        await client.query("ROLLBACK");
        const message = error instanceof Error ? error.message : "Quantum simulation rejected";
        return reply.code(400).send({ error: { code: "SIMULATION_REJECTED", message } });
      }
      const circuitDigest = createHash("sha256").update(JSON.stringify({ ...parsed.data, computeEnvironmentId })).digest("hex");
      const simulationId = randomUUID();
      await client.query(
        `INSERT INTO quantum_simulations
         (id,project_id,compute_environment_id,created_by,qubits,gate_count,shots,circuit_digest,result_summary)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
        [simulationId, projectId, computeEnvironmentId, subjectId, result.qubits, result.gateCount, result.shots, circuitDigest, JSON.stringify(result)]
      );
      await appendAuditEventInTransaction(client, {
        projectId, actorSubjectId: subjectId, eventType: "quantum.simulation.completed",
        correlationId: request.id, resourceType: "quantum_simulation", resourceId: simulationId,
        payload: { qubits: result.qubits, gateCount: result.gateCount, shots: result.shots, circuitDigest, simulator: result.simulator, computeEnvironmentId }
      });
      await client.query("COMMIT");
      return reply.code(201).send({ id: simulationId, circuitDigest, ...result });
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { /* transaction may already be aborted */ }
      throw error;
    } finally {
      client.release();
    }
  });

  app.post("/v1/projects/:projectId/approvals", { preHandler: authenticate }, async (request, reply) => {
    const projectId = (request.params as { projectId?: string }).projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }
    const idempotencyKey = request.headers["idempotency-key"];
    if (typeof idempotencyKey !== "string" || idempotencyKey.length < 16 || idempotencyKey.length > 128) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Idempotency-Key header must contain 16 to 128 characters" } });
    }
    const schema = z.object({
      actionType: z.string().trim().regex(/^[a-z][a-z0-9_.:-]{1,119}$/i),
      actionSummary: z.record(z.string(), z.unknown()),
      expiresAt: z.string().datetime()
    }).strict();
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Invalid approval proposal" } });
    }
    const expiresAt = new Date(parsed.data.expiresAt);
    const now = Date.now();
    if (expiresAt.getTime() < now + 60_000 || expiresAt.getTime() > now + 7 * 24 * 60 * 60 * 1000) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Approval expiry must be between one minute and seven days from now" } });
    }

    let actionSummary: Record<string, unknown>;
    try {
      actionSummary = normalizeApprovalSummary(parsed.data.actionSummary);
    } catch {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Approval summary is invalid or contains sensitive fields" } });
    }
    const actionDigest = digestApprovalAction(projectId, parsed.data.actionType, actionSummary as never);
    const canonicalExpiry = expiresAt.toISOString();
    const requestDigest = digestApprovalRequest(projectId, parsed.data.actionType, actionSummary as never, canonicalExpiry);
    const subjectId = request.authenticatedSubject!.subjectId;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const membership = await client.query(
        "SELECT role FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' LIMIT 1",
        [projectId, subjectId]
      );
      if (membership.rowCount === 0) {
        await client.query("ROLLBACK");
        return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Project not found" } });
      }
      const inserted = await client.query(
        `INSERT INTO approval_requests
          (id, project_id, requested_by, action_type, action_digest, action_summary, request_digest, idempotency_key, status, expires_at)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,'pending',$9::timestamptz)
         ON CONFLICT (project_id, requested_by, idempotency_key) DO NOTHING
         RETURNING id, project_id AS "projectId", requested_by AS "requestedBy", action_type AS "actionType",
                   action_digest AS "actionDigest", action_summary AS "actionSummary", status, expires_at AS "expiresAt", created_at AS "createdAt"`,
        [randomUUID(), projectId, subjectId, parsed.data.actionType, actionDigest, JSON.stringify(actionSummary), requestDigest, idempotencyKey, canonicalExpiry]
      );
      if (inserted.rowCount === 0) {
        const existing = await client.query(
          `SELECT id, project_id AS "projectId", requested_by AS "requestedBy", action_type AS "actionType",
                  action_digest AS "actionDigest", action_summary AS "actionSummary", status,
                  expires_at AS "expiresAt", created_at AS "createdAt", request_digest AS "requestDigest"
           FROM approval_requests WHERE project_id=$1 AND requested_by=$2 AND idempotency_key=$3 LIMIT 1`,
          [projectId, subjectId, idempotencyKey]
        );
        if (existing.rowCount !== 1 || existing.rows[0].requestDigest !== requestDigest) {
          await client.query("ROLLBACK");
          return reply.code(409).send({ error: { code: "IDEMPOTENCY_CONFLICT", message: "Idempotency key was used for a different approval proposal" } });
        }
        const { requestDigest: _digest, ...approval } = existing.rows[0];
        await client.query("COMMIT");
        return reply.code(200).send(approval);
      }
      const approval = inserted.rows[0];
      await appendAuditEventInTransaction(client, {
        projectId, actorSubjectId: subjectId, eventType: "approval.requested",
        correlationId: request.id, resourceType: "approval", resourceId: approval.id,
        payload: { actionType: approval.actionType, actionDigest, expiresAt: canonicalExpiry }
      });
      await client.query("COMMIT");
      return reply.code(202).send(approval);
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { /* transaction may already be aborted */ }
      throw error;
    } finally {
      client.release();
    }
  });

  app.get("/v1/projects/:projectId/approvals", { preHandler: authenticate }, async (request, reply) => {
    const projectId = (request.params as { projectId?: string }).projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }
    const subjectId = request.authenticatedSubject!.subjectId;
    const membership = await pool.query(
      "SELECT 1 FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' LIMIT 1",
      [projectId, subjectId]
    );
    if (membership.rowCount === 0) return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Project not found" } });
    const result = await pool.query(
      `SELECT id, project_id AS "projectId", requested_by AS "requestedBy", action_type AS "actionType",
              action_digest AS "actionDigest", action_summary AS "actionSummary", status,
              expires_at AS "expiresAt", decided_by AS "decidedBy", decided_at AS "decidedAt",
              decision, created_at AS "createdAt"
       FROM approval_requests WHERE project_id=$1 ORDER BY created_at DESC LIMIT 100`,
      [projectId]
    );
    return { items: result.rows };
  });

  app.post("/v1/projects/:projectId/approvals/:approvalId/decision", { preHandler: authenticate }, async (request, reply) => {
    const params = request.params as { projectId?: string; approvalId?: string };
    const projectId = params.projectId;
    const approvalId = params.approvalId;
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!projectId || !uuidPattern.test(projectId) || !approvalId || !uuidPattern.test(approvalId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Valid projectId and approvalId are required" } });
    }
    const idempotencyKey = request.headers["idempotency-key"];
    if (typeof idempotencyKey !== "string" || idempotencyKey.length < 16 || idempotencyKey.length > 128) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "Idempotency-Key header must contain 16 to 128 characters" } });
    }
    const schema = z.object({
      decision: z.enum(["approve", "reject"]),
      reviewedDigest: z.string().regex(/^[a-f0-9]{64}$/)
    }).strict();
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A decision and reviewedDigest are required" } });

    const subjectId = request.authenticatedSubject!.subjectId;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const membership = await client.query(
        "SELECT role FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' LIMIT 1",
        [projectId, subjectId]
      );
      if (membership.rowCount === 0) {
        await client.query("ROLLBACK");
        return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Project not found" } });
      }
      if (request.authenticatedSubject!.claims["nexus:principal_type"] !== "human") {
        await client.query("ROLLBACK");
        return reply.code(403).send({ error: { code: "HUMAN_APPROVER_REQUIRED", message: "Only an authenticated human principal may decide an approval" } });
      }
      if (!["owner", "admin"].includes(membership.rows[0].role)) {
        await client.query("ROLLBACK");
        return reply.code(403).send({ error: { code: "FORBIDDEN", message: "Approval decisions require project owner or admin" } });
      }
      const selected = await client.query(
        `SELECT id, requested_by, action_type, action_digest, status, expires_at, decided_by, decided_at,
                decision, decision_idempotency_key
         FROM approval_requests WHERE id=$1 AND project_id=$2 FOR UPDATE`,
        [approvalId, projectId]
      );
      if (selected.rowCount !== 1) {
        await client.query("ROLLBACK");
        return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Approval request not found" } });
      }
      const approval = selected.rows[0];
      if (approval.requested_by === subjectId) {
        await client.query("ROLLBACK");
        return reply.code(403).send({ error: { code: "SELF_APPROVAL_BLOCKED", message: "The requester cannot approve or reject their own action" } });
      }
      if (approval.action_digest !== parsed.data.reviewedDigest) {
        await client.query("ROLLBACK");
        return reply.code(409).send({ error: { code: "DIGEST_MISMATCH", message: "The reviewed action does not match the stored immutable action digest" } });
      }
      if (approval.status !== "pending") {
        const sameRetry = approval.decided_by === subjectId &&
          approval.decision_idempotency_key === idempotencyKey &&
          approval.decision === parsed.data.decision;
        if (sameRetry) {
          await client.query("COMMIT");
          return { id: approvalId, status: approval.status, decision: approval.decision, decidedAt: approval.decided_at };
        }
        await client.query("ROLLBACK");
        return reply.code(409).send({ error: { code: "APPROVAL_ALREADY_DECIDED", message: "This approval request is no longer pending" } });
      }
      if (new Date(approval.expires_at).getTime() <= Date.now()) {
        await client.query(
          "UPDATE approval_requests SET status='expired', decided_at=now() WHERE id=$1 AND project_id=$2",
          [approvalId, projectId]
        );
        await appendAuditEventInTransaction(client, {
          projectId, actorSubjectId: subjectId, eventType: "approval.expired",
          correlationId: request.id, resourceType: "approval", resourceId: approvalId,
          payload: { actionType: approval.action_type, actionDigest: approval.action_digest }
        });
        await client.query("COMMIT");
        return reply.code(409).send({ error: { code: "APPROVAL_EXPIRED", message: "The approval request has expired" } });
      }
      const status = parsed.data.decision === "approve" ? "approved" : "rejected";
      const updated = await client.query(
        `UPDATE approval_requests
         SET status=$3, decided_by=$4, decided_at=now(), decision=$5, decision_idempotency_key=$6
         WHERE id=$1 AND project_id=$2
         RETURNING id, status, decision, decided_by AS "decidedBy", decided_at AS "decidedAt", action_digest AS "actionDigest"`,
        [approvalId, projectId, status, subjectId, parsed.data.decision, idempotencyKey]
      );
      await appendAuditEventInTransaction(client, {
        projectId, actorSubjectId: subjectId, eventType: status === "approved" ? "approval.approved" : "approval.rejected",
        correlationId: request.id, resourceType: "approval", resourceId: approvalId,
        payload: { actionType: approval.action_type, actionDigest: approval.action_digest, decision: parsed.data.decision }
      });
      await client.query("COMMIT");
      return updated.rows[0];
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { /* transaction may already be aborted */ }
      throw error;
    } finally {
      client.release();
    }
  });

  app.get("/v1/projects/:projectId/audit-events", { preHandler: authenticate }, async (request, reply) => {
    const params = request.params as { projectId?: string };
    const projectId = params.projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }
    const subjectId = request.authenticatedSubject!.subjectId;
    const result = await pool.query(
      `SELECT ae.id, ae.sequence::text AS sequence, ae.actor_subject_id AS "actorSubjectId",
              ae.event_type AS "eventType", ae.resource_type AS "resourceType",
              ae.resource_id AS "resourceId", ae.correlation_id AS "correlationId",
              ae.payload, ae.previous_event_digest AS "previousEventDigest",
              ae.event_digest AS "eventDigest", ae.occurred_at AS "occurredAt"
       FROM audit_events ae
       INNER JOIN project_memberships pm ON pm.project_id = ae.project_id
       WHERE ae.project_id = $1 AND pm.subject_id = $2 AND pm.status = 'active'
       ORDER BY ae.sequence DESC
       LIMIT 100`,
      [projectId, subjectId]
    );
    return { items: result.rows };
  });

  app.get("/v1/projects/:projectId/audit-events/verify", { preHandler: authenticate }, async (request, reply) => {
    const params = request.params as { projectId?: string };
    const projectId = params.projectId;
    if (!projectId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
      return reply.code(400).send({ error: { code: "VALIDATION_ERROR", message: "A valid projectId is required" } });
    }
    const subjectId = request.authenticatedSubject!.subjectId;
    const membership = await pool.query(
      `SELECT role FROM project_memberships
       WHERE project_id = $1 AND subject_id = $2 AND status = 'active'
       LIMIT 1`,
      [projectId, subjectId]
    );
    if (membership.rowCount === 0) {
      return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Project not found" } });
    }
    if (!["owner", "admin"].includes(membership.rows[0].role)) {
      return reply.code(403).send({ error: { code: "FORBIDDEN", message: "Audit verification requires project owner or admin" } });
    }
    return await verifyProjectAuditChain(projectId);
  });

  app.get("/v1/integrations/status", { preHandler: authenticate }, async () => ({
    aiProviders: {
      googleGemini: !config.geminiApiKey ? "api_key_missing" : !config.geminiModel ? "model_selection_required" : "configured",
      meshy: !config.meshyApiKey ? "api_key_missing" : "configured_not_connected"
    },
    googleWorkspace: {
      driveOAuthClient: config.googleOAuthClientId && config.googleOAuthClientSecret && config.googleOAuthRedirectUri
        ? "configured"
        : "not_configured",
      driveUserAuthorization: "not_connected",
      docsApiAdapter: "installed_not_connected",
      sheetsApiAdapter: "installed_not_connected",
      gmailApi: "not_implemented"
    },
    note: "Configuration status only. No provider calls or synchronization are implied."
  }));

  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: { name: error.name, code: (error as { code?: string }).code } }, "Request failed");
    if (reply.sent) return;
    const status = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    return reply.code(status).send({
      error: {
        code: status === 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR",
        message: status === 500 ? "An unexpected error occurred" : "Request could not be processed"
      }
    });
  });

  return app;
}

const app = buildServer();

async function shutdown(signal: string) {
  app.log.info({ signal }, "Shutting down NEXUS CORE API");
  try {
    await app.close();
    await pool.end();
    process.exit(0);
  } catch {
    process.exit(1);
  }
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error({ err: error }, "Failed to start NEXUS CORE API");
  process.exit(1);
}
