import { createHash, randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "../db.js";

type JsonPrimitive = string | number | boolean | null;
type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export interface AppendAuditEventInput {
  projectId: string;
  actorSubjectId: string;
  eventType: string;
  correlationId: string;
  resourceType?: string;
  resourceId?: string;
  payload: Record<string, unknown>;
}

interface CanonicalAuditEvent {
  id: string;
  projectId: string;
  sequence: string;
  actorSubjectId: string;
  eventType: string;
  resourceType: string | null;
  resourceId: string | null;
  correlationId: string;
  payload: JsonValue;
  occurredAt: string;
  previousEventDigest: string | null;
}

const FORBIDDEN_PAYLOAD_KEY = /(authorization|access.?token|refresh.?token|secret|password|api.?key|credential|cookie|private.?key)/i;
const MAX_PAYLOAD_BYTES = 16_384;

function normalizeJson(value: unknown, depth = 0): JsonValue {
  if (depth > 12) throw new Error("Audit payload nesting exceeds the allowed depth");
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return value.map((item) => normalizeJson(item, depth + 1));
  if (typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const output: Record<string, JsonValue> = Object.create(null) as Record<string, JsonValue>;
    for (const [key, item] of Object.entries(value)) {
      if (FORBIDDEN_PAYLOAD_KEY.test(key)) {
        throw new Error(`Audit payload contains a prohibited sensitive field: ${key}`);
      }
      output[key] = normalizeJson(item, depth + 1);
    }
    return output;
  }
  throw new Error("Audit payload must contain only plain JSON values");
}

function stableStringify(value: JsonValue | CanonicalAuditEvent): string {
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key] as JsonValue)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function digestEvent(event: CanonicalAuditEvent): string {
  return createHash("sha256").update(stableStringify(event)).digest("hex");
}

function validateInput(input: AppendAuditEventInput): JsonValue {
  if (!input.projectId || !input.actorSubjectId || !input.eventType || !input.correlationId) {
    throw new Error("Audit event project, actor, type, and correlation ID are required");
  }
  if (!/^[a-z][a-z0-9_.:-]{1,119}$/i.test(input.eventType)) {
    throw new Error("Audit event type has an invalid format");
  }
  const payload = normalizeJson(input.payload);
  if (Buffer.byteLength(stableStringify(payload), "utf8") > MAX_PAYLOAD_BYTES) {
    throw new Error("Audit payload exceeds 16 KB");
  }
  return payload;
}

/** Append one event inside a caller-owned transaction. */
export async function appendAuditEventInTransaction(
  client: PoolClient,
  input: AppendAuditEventInput
): Promise<{ id: string; sequence: string; eventDigest: string; occurredAt: string }> {
  const payload = validateInput(input);
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [input.projectId]);

  const latest = await client.query<{ sequence: string; event_digest: string }>(
    "SELECT sequence::text, event_digest FROM audit_events WHERE project_id = $1 ORDER BY sequence DESC LIMIT 1",
    [input.projectId]
  );
  const sequence = (BigInt(latest.rows[0]?.sequence ?? "0") + 1n).toString();
  const previousEventDigest = latest.rows[0]?.event_digest ?? null;
  const occurredAt = new Date().toISOString();

  const event: CanonicalAuditEvent = {
    id: randomUUID(),
    projectId: input.projectId,
    sequence,
    actorSubjectId: input.actorSubjectId,
    eventType: input.eventType,
    resourceType: input.resourceType ?? null,
    resourceId: input.resourceId ?? null,
    correlationId: input.correlationId,
    payload,
    occurredAt,
    previousEventDigest
  };
  const eventDigest = digestEvent(event);

  await client.query(
    `INSERT INTO audit_events
     (id, project_id, sequence, actor_subject_id, event_type, resource_type, resource_id,
      correlation_id, payload, previous_event_digest, event_digest, occurred_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12::timestamptz)`,
    [
      event.id, event.projectId, event.sequence, event.actorSubjectId, event.eventType,
      event.resourceType, event.resourceId, event.correlationId, JSON.stringify(event.payload),
      event.previousEventDigest, eventDigest, event.occurredAt
    ]
  );

  return { id: event.id, sequence, eventDigest, occurredAt };
}

export async function appendAuditEvent(input: AppendAuditEventInput) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await appendAuditEventInTransaction(client, input);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function verifyProjectAuditChain(projectId: string): Promise<{
  valid: boolean;
  checkedEvents: number;
  failureSequence?: string;
}> {
  const result = await pool.query<{
    id: string;
    project_id: string;
    sequence: string;
    actor_subject_id: string;
    event_type: string;
    resource_type: string | null;
    resource_id: string | null;
    correlation_id: string;
    payload: Record<string, unknown>;
    previous_event_digest: string | null;
    event_digest: string;
    occurred_at: Date;
  }>(
    `SELECT id, project_id, sequence::text, actor_subject_id, event_type, resource_type,
            resource_id, correlation_id, payload, previous_event_digest, event_digest, occurred_at
     FROM audit_events WHERE project_id = $1 ORDER BY sequence ASC`,
    [projectId]
  );

  let expectedPrevious: string | null = null;
  let expectedSequence = 1n;
  for (const row of result.rows) {
    if (BigInt(row.sequence) !== expectedSequence || row.previous_event_digest !== expectedPrevious) {
      return { valid: false, checkedEvents: Number(expectedSequence - 1n), failureSequence: row.sequence };
    }

    const event: CanonicalAuditEvent = {
      id: row.id,
      projectId: row.project_id,
      sequence: row.sequence,
      actorSubjectId: row.actor_subject_id,
      eventType: row.event_type,
      resourceType: row.resource_type,
      resourceId: row.resource_id,
      correlationId: row.correlation_id,
      payload: normalizeJson(row.payload),
      occurredAt: new Date(row.occurred_at).toISOString(),
      previousEventDigest: row.previous_event_digest
    };
    const calculated = digestEvent(event);
    if (calculated !== row.event_digest) {
      return { valid: false, checkedEvents: Number(expectedSequence - 1n), failureSequence: row.sequence };
    }
    expectedPrevious = row.event_digest;
    expectedSequence += 1n;
  }

  return { valid: true, checkedEvents: result.rows.length };
}
