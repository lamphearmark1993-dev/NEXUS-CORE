import { createHash } from "node:crypto";
import { z } from "zod";
import { pool } from "../db.js";
import { appendAuditEventInTransaction } from "../audit/audit.js";

const workerIdSchema = z.string().trim().min(3).max(64).regex(/^[a-zA-Z0-9_-]+$/);
const leaseSecondsSchema = z.number().int().min(15).max(600);
const resultSchema = z.record(z.unknown());

export interface ClaimedCreativeJob {
  id: string;
  projectId: string;
  briefId: string | null;
  jobType: string;
  input: Record<string, unknown>;
  attemptCount: number;
  maxAttempts: number;
  leaseExpiresAt: string;
}

/** Claims one queued job using SKIP LOCKED; safe for concurrent worker processes. */
export async function claimNextCreativeJob(workerId: string, leaseSeconds = 90): Promise<ClaimedCreativeJob | null> {
  const worker = workerIdSchema.parse(workerId);
  const lease = leaseSecondsSchema.parse(leaseSeconds);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const candidate = await client.query(
      `SELECT id, project_id, brief_id, job_type, input, attempt_count, max_attempts
       FROM creative_jobs
       WHERE status='queued' AND attempt_count < max_attempts
       ORDER BY priority DESC, created_at ASC
       LIMIT 1
       FOR UPDATE SKIP LOCKED`
    );
    if (candidate.rowCount !== 1) {
      await client.query("COMMIT");
      return null;
    }
    const job = candidate.rows[0];
    const updated = await client.query(
      `UPDATE creative_jobs
       SET status='planning', worker_id=$2,
           lease_expires_at=now() + ($3 * interval '1 second'),
           heartbeat_at=now(), started_at=COALESCE(started_at, now()),
           attempt_count=attempt_count + 1, updated_at=now()
       WHERE id=$1
       RETURNING id, project_id AS "projectId", brief_id AS "briefId",
                 job_type AS "jobType", input, attempt_count AS "attemptCount",
                 max_attempts AS "maxAttempts", lease_expires_at AS "leaseExpiresAt"`,
      [job.id, worker, lease]
    );
    const claimed = updated.rows[0] as ClaimedCreativeJob;
    await appendAuditEventInTransaction(client, {
      projectId: claimed.projectId,
      actorSubjectId: "service:creative-worker",
      eventType: "creative_job.claimed",
      correlationId: claimed.id,
      resourceType: "creative_job",
      resourceId: claimed.id,
      payload: { workerId: worker, attemptCount: claimed.attemptCount, leaseExpiresAt: claimed.leaseExpiresAt }
    });
    await client.query("COMMIT");
    return claimed;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* transaction may already be aborted */ }
    throw error;
  } finally {
    client.release();
  }
}

/** Renews a live worker lease; expired or reassigned jobs cannot be revived by an old worker. */
export async function heartbeatCreativeJob(jobId: string, workerId: string, leaseSeconds = 90): Promise<boolean> {
  const id = z.string().uuid().parse(jobId);
  const worker = workerIdSchema.parse(workerId);
  const lease = leaseSecondsSchema.parse(leaseSeconds);
  const result = await pool.query(
    `UPDATE creative_jobs
     SET heartbeat_at=now(), lease_expires_at=now() + ($3 * interval '1 second'), updated_at=now()
     WHERE id=$1 AND worker_id=$2 AND status IN ('planning','running') AND lease_expires_at > now()
     RETURNING id`,
    [id, worker, lease]
  );
  return result.rowCount === 1;
}

export async function markCreativeJobRunning(jobId: string, workerId: string): Promise<boolean> {
  const id = z.string().uuid().parse(jobId);
  const worker = workerIdSchema.parse(workerId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE creative_jobs SET status='running', updated_at=now()
       WHERE id=$1 AND worker_id=$2 AND status='planning' AND lease_expires_at > now()
       RETURNING project_id`,
      [id, worker]
    );
    if (updated.rowCount !== 1) {
      await client.query("ROLLBACK");
      return false;
    }
    await appendAuditEventInTransaction(client, {
      projectId: updated.rows[0].project_id,
      actorSubjectId: "service:creative-worker",
      eventType: "creative_job.started",
      correlationId: id,
      resourceType: "creative_job",
      resourceId: id,
      payload: { workerId: worker }
    });
    await client.query("COMMIT");
    return true;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* transaction may already be aborted */ }
    throw error;
  } finally {
    client.release();
  }
}

export async function completeCreativeJob(
  jobId: string,
  workerId: string,
  result: Record<string, unknown>
): Promise<boolean> {
  const id = z.string().uuid().parse(jobId);
  const worker = workerIdSchema.parse(workerId);
  const parsed = resultSchema.parse(result);
  const serialized = JSON.stringify(parsed);
  if (Buffer.byteLength(serialized, "utf8") > 65_536) throw new Error("Creative job result exceeds 64 KiB");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE creative_jobs
       SET status='succeeded', result=$3::jsonb, error_summary=NULL,
           worker_id=NULL, lease_expires_at=NULL, heartbeat_at=NULL,
           finished_at=now(), updated_at=now()
       WHERE id=$1 AND worker_id=$2 AND status='running' AND lease_expires_at > now()
       RETURNING project_id`,
      [id, worker, serialized]
    );
    if (updated.rowCount !== 1) {
      await client.query("ROLLBACK");
      return false;
    }
    await appendAuditEventInTransaction(client, {
      projectId: updated.rows[0].project_id,
      actorSubjectId: "service:creative-worker",
      eventType: "creative_job.succeeded",
      correlationId: id,
      resourceType: "creative_job",
      resourceId: id,
      payload: { workerId: worker, resultDigest: createHash("sha256").update(serialized).digest("hex") }
    });
    await client.query("COMMIT");
    return true;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* transaction may already be aborted */ }
    throw error;
  } finally {
    client.release();
  }
}

export async function failCreativeJob(jobId: string, workerId: string, errorSummary: string): Promise<"queued" | "failed" | "stale"> {
  const id = z.string().uuid().parse(jobId);
  const worker = workerIdSchema.parse(workerId);
  const rawSummary = z.string().trim().min(1).max(2000).parse(errorSummary);
  const summary = rawSummary
    .replace(/(api[_-]?key|authorization|bearer|token|secret|password)\s*[:=]\s*[^\s,;]+/gi, "$1=[REDACTED]")
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(/[\r\n]+/g, " ")
    .slice(0, 2000);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const selected = await client.query(
      `SELECT project_id, attempt_count, max_attempts
       FROM creative_jobs
       WHERE id=$1 AND worker_id=$2 AND status IN ('planning','running') AND lease_expires_at > now()
       FOR UPDATE`,
      [id, worker]
    );
    if (selected.rowCount !== 1) {
      await client.query("ROLLBACK");
      return "stale";
    }
    const job = selected.rows[0];
    const nextStatus = job.attempt_count < job.max_attempts ? "queued" : "failed";
    await client.query(
      `UPDATE creative_jobs
       SET status=$3, error_summary=$4, worker_id=NULL, lease_expires_at=NULL,
           heartbeat_at=NULL, finished_at=CASE WHEN $3='failed' THEN now() ELSE NULL END,
           updated_at=now()
       WHERE id=$1 AND worker_id=$2`,
      [id, worker, nextStatus, summary]
    );
    await appendAuditEventInTransaction(client, {
      projectId: job.project_id,
      actorSubjectId: "service:creative-worker",
      eventType: nextStatus === "queued" ? "creative_job.retry_queued" : "creative_job.failed",
      correlationId: id,
      resourceType: "creative_job",
      resourceId: id,
      payload: { workerId: worker, attemptCount: job.attempt_count, maxAttempts: job.max_attempts, errorDigest: createHash("sha256").update(summary).digest("hex") }
    });
    await client.query("COMMIT");
    return nextStatus;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* transaction may already be aborted */ }
    throw error;
  } finally {
    client.release();
  }
}


/** Recovers expired worker leases in bounded batches; retries are limited by each job's max_attempts. */
export async function recoverExpiredCreativeJobs(batchSize = 50): Promise<{ requeued: number; failed: number }> {
  const limit = z.number().int().min(1).max(200).parse(batchSize);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const expired = await client.query(
      `SELECT id, project_id, worker_id, attempt_count, max_attempts
       FROM creative_jobs
       WHERE status IN ('planning','running') AND lease_expires_at <= now()
       ORDER BY lease_expires_at ASC
       LIMIT $1
       FOR UPDATE SKIP LOCKED`,
      [limit]
    );
    let requeued = 0;
    let failed = 0;
    for (const job of expired.rows) {
      const nextStatus = job.attempt_count < job.max_attempts ? "queued" : "failed";
      await client.query(
        `UPDATE creative_jobs
         SET status=$2, error_summary='Worker lease expired',
             worker_id=NULL, lease_expires_at=NULL, heartbeat_at=NULL,
             finished_at=CASE WHEN $2='failed' THEN now() ELSE NULL END,
             updated_at=now()
         WHERE id=$1`,
        [job.id, nextStatus]
      );
      await appendAuditEventInTransaction(client, {
        projectId: job.project_id,
        actorSubjectId: "service:creative-worker",
        eventType: nextStatus === "queued" ? "creative_job.lease_recovered" : "creative_job.lease_exhausted",
        correlationId: job.id,
        resourceType: "creative_job",
        resourceId: job.id,
        payload: { previousWorkerId: job.worker_id, attemptCount: job.attempt_count, maxAttempts: job.max_attempts }
      });
      if (nextStatus === "queued") requeued += 1;
      else failed += 1;
    }
    await client.query("COMMIT");
    return { requeued, failed };
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* transaction may already be aborted */ }
    throw error;
  } finally {
    client.release();
  }
}
