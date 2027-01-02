// Bridges the shared policy package and integration registry into the app server.
// The canonical policy lives in `packages/policy`; the app must not fork it.
import { readFileSync } from "node:fs";
import {
  appendAuditEvent, verifyAuditChain, redactSecrets, evaluateSession,
  isSensitiveAction, SENSITIVE_ACTIONS
} from "../../../packages/policy/index.mjs";

const REGISTRY_URL = new URL("../../../docs/integrations/integration-registry.json", import.meta.url);

let registryCache = null;

export function loadRegistry() {
  if (registryCache) return registryCache;
  const parsed = JSON.parse(readFileSync(REGISTRY_URL, "utf8"));
  const integrations = parsed.integrations ?? [];
  registryCache = Object.freeze({
    version: parsed.version ?? null,
    generatedAt: parsed.generatedAt ?? null,
    note: parsed.note ?? "",
    integrations: Object.freeze(integrations.map((entry) => Object.freeze({ ...entry })))
  });
  return registryCache;
}

// Integration state as the app may report it. Connectivity is whatever the
// registry declares; the app never upgrades an entry to connected on its own.
export function integrationStates() {
  return loadRegistry().integrations.map((entry) => ({
    integration: entry.id,
    name: entry.name,
    category: entry.category,
    status: entry.status,
    adapter: entry.adapter === true,
    sensitiveOperations: entry.sensitiveOperations ?? [],
    evidence: entry.evidence ?? null
  }));
}

export function registrySummary() {
  const { generatedAt, note, integrations } = loadRegistry();
  const counts = { connected: 0, unavailable: 0, disconnected: 0 };
  for (const entry of integrations) if (entry.status in counts) counts[entry.status] += 1;
  return {
    generatedAt,
    note,
    counts,
    total: integrations.length,
    wiredAdapters: integrations.filter((entry) => entry.adapter === true).length
  };
}

// Sessions are evaluated by the shared policy so expiry and revocation rules are
// not reimplemented here.
export function evaluateTokenSession(payload) {
  if (!payload || typeof payload.sub !== "string") return { valid: false, reason: "UNAUTHENTICATED" };
  return evaluateSession({
    session: {
      subject: payload.sub,
      expiresAt: Number(payload.exp),
      revokedAt: payload.revokedAt ?? null
    }
  });
}

export function sensitiveActions() {
  return [...SENSITIVE_ACTIONS];
}

export { isSensitiveAction };

// Appends one tamper-evident audit record. Credential-shaped fields are removed
// before hashing so secrets cannot be committed to the chain or returned by the
// audit route.
export function recordAudit(db, { type, action, target, payload = {}, actor = "owner" }) {
  db.audit ||= [];
  const event = {
    type,
    action: action ?? null,
    actor,
    target: target ?? null,
    sensitive: action ? isSensitiveAction(action) : false,
    payload: redactSecrets(payload),
    at: new Date().toISOString()
  };
  const previous = db.audit.at(-1)?.digest ?? null;
  const record = appendAuditEvent(previous, event);
  db.audit.push(record);
  return record;
}

export function auditTrail(db, limit = 100) {
  const records = db.audit || [];
  const recent = records.slice(-Math.max(1, Math.min(500, limit)));
  return {
    total: records.length,
    verified: verifyAuditChain(records),
    events: recent.map((record) => ({ ...record.event, digest: record.digest, previousDigest: record.previousDigest }))
  };
}
