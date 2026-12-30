import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { PoolClient } from "pg";
import { authenticate } from "../auth.js";
import { pool } from "../db.js";
import { appendAuditEventInTransaction } from "../audit/audit.js";
import { vpnProfileSchema, vpnToggleSchema } from "./contracts.js";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Params = { projectId?: string; profileId?: string };
type SubjectRequest = FastifyRequest & { authenticatedSubject: { subjectId: string } | null };

function fail(reply: FastifyReply, status: number, code: string, message: string) {
  return reply.code(status).send({ error: { code, message } });
}
function validProject(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}
async function projectAccess(request: FastifyRequest, reply: FastifyReply, projectId: string) {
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
async function lockMembership(client: PoolClient, projectId: string, subjectId: string) {
  const result = await client.query<{ role: string }>(
    "SELECT role FROM project_memberships WHERE project_id=$1 AND subject_id=$2 AND status='active' FOR SHARE",
    [projectId, subjectId]
  );
  return result.rows[0]?.role ?? null;
}

export async function vpnControlRoutes(app: FastifyInstance) {
  app.get("/v1/projects/:projectId/vpn/profiles", { preHandler: authenticate }, async (request, reply) => {
    const projectId = (request.params as Params).projectId;
    if (!validProject(projectId)) return fail(reply, 400, "VALIDATION_ERROR", "A valid projectId is required");
    const access = await projectAccess(request, reply, projectId);
    if (!access) return;
    const result = await pool.query(
      `SELECT profile_id AS "profileId", display_name AS "displayName", provider, mode, protocol, platform,
              auto_connect AS "autoConnect", kill_switch AS "killSwitch", split_tunnel AS "splitTunnel",
              desired_enabled AS "desiredEnabled", actual_state AS "actualState",
              last_handshake_at AS "lastHandshakeAt", last_error_code AS "lastErrorCode",
              created_at AS "createdAt", updated_at AS "updatedAt"
       FROM vpn_profiles WHERE project_id=$1 ORDER BY updated_at DESC LIMIT 100`,
      [projectId]
    );
    return { items: result.rows };
  });

  app.post("/v1/projects/:projectId/vpn/profiles", { preHandler: authenticate }, async (request, reply) => {
    const projectId = (request.params as Params).projectId;
    if (!validProject(projectId)) return fail(reply, 400, "VALIDATION_ERROR", "A valid projectId is required");
    const parsed = vpnProfileSchema.safeParse(request.body);
    if (!parsed.success) return fail(reply, 400, "VALIDATION_ERROR", "Invalid VPN profile");
    const profile = parsed.data;
    if (profile.mode === "custom_configuration" && !profile.configSecretRef?.startsWith("vault://")) {
      return fail(reply, 400, "INVALID_SECRET_REFERENCE", "Custom VPN configuration must use an encrypted vault:// secret reference");
    }
    const access = await projectAccess(request, reply, projectId);
    if (!access) return;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const role = await lockMembership(client, projectId, access.subjectId);
      if (!role) { await client.query("ROLLBACK"); return fail(reply, 404, "NOT_FOUND", "Project not found"); }
      if (!["owner", "admin", "member"].includes(role)) { await client.query("ROLLBACK"); return fail(reply, 403, "FORBIDDEN", "Insufficient project permissions"); }
      const inserted = await client.query(
        `INSERT INTO vpn_profiles
          (id, project_id, profile_id, display_name, provider, mode, protocol, platform, config_secret_ref,
           auto_connect, kill_switch, split_tunnel, desired_enabled, actual_state, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,false,'disconnected',$13)
         ON CONFLICT (project_id, profile_id) DO NOTHING
         RETURNING profile_id AS "profileId", display_name AS "displayName", provider, mode, protocol, platform,
                   auto_connect AS "autoConnect", kill_switch AS "killSwitch", split_tunnel AS "splitTunnel",
                   desired_enabled AS "desiredEnabled", actual_state AS "actualState", created_at AS "createdAt"`,
        [randomUUID(), projectId, profile.profileId, profile.displayName, profile.provider, profile.mode,
          profile.protocol, profile.platform, profile.configSecretRef ?? null, profile.autoConnect,
          profile.killSwitch, profile.splitTunnel, access.subjectId]
      );
      if (!inserted.rowCount) { await client.query("ROLLBACK"); return fail(reply, 409, "DUPLICATE_PROFILE", "A VPN profile with this profileId already exists"); }
      await appendAuditEventInTransaction(client, {
        projectId, actorSubjectId: access.subjectId, eventType: "vpn.profile.created",
        correlationId: request.id, resourceType: "vpn_profile", resourceId: inserted.rows[0].profileId,
        payload: { provider: profile.provider, mode: profile.mode, protocol: profile.protocol, platform: profile.platform, initialState: "disconnected" }
      });
      await client.query("COMMIT");
      return reply.code(201).send(inserted.rows[0]);
    } catch (cause) {
      try { await client.query("ROLLBACK"); } catch { /* transaction already aborted */ }
      if ((cause as { code?: string }).code === "23505") return fail(reply, 409, "DUPLICATE_PROFILE", "A VPN profile with this profileId already exists");
      throw cause;
    } finally {
      client.release();
    }
  });

  app.post("/v1/projects/:projectId/vpn/profiles/:profileId/connection-requests", { preHandler: authenticate }, async (request, reply) => {
    const { projectId, profileId } = request.params as Params;
    if (!validProject(projectId) || !profileId || !/^[a-z][a-z0-9_.-]{2,79}$/.test(profileId)) {
      return fail(reply, 400, "VALIDATION_ERROR", "Valid projectId and profileId are required");
    }
    const parsed = vpnToggleSchema.safeParse({ ...(request.body as object), profileId });
    if (!parsed.success) return fail(reply, 400, "VALIDATION_ERROR", "Invalid VPN connection request");
    const idempotencyKey = request.headers["idempotency-key"];
    if (typeof idempotencyKey !== "string" || idempotencyKey.length < 16 || idempotencyKey.length > 128) {
      return fail(reply, 400, "VALIDATION_ERROR", "Idempotency-Key header must contain 16 to 128 characters");
    }
    const access = await projectAccess(request, reply, projectId);
    if (!access) return;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const role = await lockMembership(client, projectId, access.subjectId);
      if (!role) { await client.query("ROLLBACK"); return fail(reply, 404, "NOT_FOUND", "Project not found"); }
      const profile = await client.query<{ id: string; actualState: string }>(
        "SELECT id, actual_state AS \"actualState\" FROM vpn_profiles WHERE project_id=$1 AND profile_id=$2 FOR UPDATE",
        [projectId, profileId]
      );
      if (!profile.rowCount) { await client.query("ROLLBACK"); return fail(reply, 404, "NOT_FOUND", "VPN profile not found"); }
      const requestId = randomUUID();
      const inserted = await client.query(
        `INSERT INTO vpn_connection_requests
          (id, project_id, vpn_profile_id, requested_enabled, idempotency_key, requested_by, request_correlation_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (project_id, idempotency_key) DO NOTHING
         RETURNING id, requested_enabled AS "requestedEnabled", status, created_at AS "createdAt"`,
        [requestId, projectId, profile.rows[0].id, parsed.data.enabled, idempotencyKey, access.subjectId, request.id]
      );
      if (!inserted.rowCount) { await client.query("ROLLBACK"); return fail(reply, 409, "DUPLICATE_REQUEST", "This idempotency key has already been used"); }
      await client.query(
        "UPDATE vpn_profiles SET desired_enabled=$3, updated_at=now() WHERE id=$1 AND project_id=$2",
        [profile.rows[0].id, projectId, parsed.data.enabled]
      );
      await appendAuditEventInTransaction(client, {
        projectId, actorSubjectId: access.subjectId, eventType: "vpn.connection.requested",
        correlationId: request.id, resourceType: "vpn_connection_request", resourceId: requestId,
        payload: { profileId, requestedEnabled: parsed.data.enabled, observedActualState: profile.rows[0].actualState, commandStatus: "queued" }
      });
      await client.query("COMMIT");
      return reply.code(202).send({
        ...inserted.rows[0],
        actualState: profile.rows[0].actualState,
        message: "Request queued. A trusted device agent must apply the tunnel change and report verified operating-system state."
      });
    } catch (cause) {
      try { await client.query("ROLLBACK"); } catch { /* transaction already aborted */ }
      if ((cause as { code?: string }).code === "23505") return fail(reply, 409, "DUPLICATE_REQUEST", "This idempotency key has already been used");
      throw cause;
    } finally {
      client.release();
    }
  });
}
