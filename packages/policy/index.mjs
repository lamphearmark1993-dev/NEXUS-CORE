import { createHash, timingSafeEqual } from 'node:crypto';

export const SENSITIVE_ACTIONS = new Set([
  'finance.commit', 'contract.accept', 'ip.change', 'security.change',
  'production.authorize', 'purchase.commit', 'registration.submit',
  'deployment.production', 'external.commitment.send'
]);

export function isSensitiveAction(action) {
  return SENSITIVE_ACTIONS.has(action);
}

export function authorize({ actor, projectId, action, resourceProjectId = projectId }) {
  if (!actor || typeof actor.subject !== 'string' || !actor.subject) return { allowed: false, reason: 'UNAUTHENTICATED' };
  if (!projectId || resourceProjectId !== projectId) return { allowed: false, reason: 'PROJECT_SCOPE_MISMATCH' };
  const membership = actor.memberships?.[projectId];
  if (!membership || membership.status !== 'active') return { allowed: false, reason: 'NO_ACTIVE_MEMBERSHIP' };
  const grants = membership.permissions ?? [];
  if (!grants.includes(action) && !grants.includes('*')) return { allowed: false, reason: 'PERMISSION_DENIED' };
  if (isSensitiveAction(action) && actor.kind === 'agent') return { allowed: false, reason: 'HUMAN_APPROVAL_REQUIRED' };
  return { allowed: true, reason: 'PERMITTED' };
}

export function actionDigest({ projectId, action, payload }) {
  const canonical = JSON.stringify({ projectId, action, payload });
  return createHash('sha256').update(canonical).digest('hex');
}

export function createApproval({ id, projectId, requester, action, payload, expiresAt, idempotencyKey }) {
  if (!id || !projectId || !requester || !action || !idempotencyKey) throw new TypeError('Missing required approval fields');
  if (!isSensitiveAction(action)) throw new Error('Approval queue is reserved for gated actions');
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) throw new Error('Approval expiry must be in the future');
  return Object.freeze({
    id, projectId, requester, action, payload,
    digest: actionDigest({ projectId, action, payload }),
    expiresAt, idempotencyKey, status: 'pending', decision: null, consumedAt: null
  });
}

export function decideApproval(approval, { actor, decision, now = Date.now() }) {
  if (!approval || approval.status !== 'pending') throw new Error('Approval is not pending');
  if (!actor || actor.kind !== 'human' || !actor.subject) throw new Error('Human decision-maker required');
  if (actor.subject === approval.requester) throw new Error('Requester cannot approve their own action');
  if (now >= approval.expiresAt) throw new Error('Approval expired');
  if (!['approved', 'rejected'].includes(decision)) throw new Error('Invalid decision');
  return Object.freeze({ ...approval, status: decision, decision: Object.freeze({ actor: actor.subject, at: now, digest: approval.digest }) });
}

export function verifyApproval(approval, { projectId, action, payload, now = Date.now() }) {
  if (!approval || approval.status !== 'approved' || now >= approval.expiresAt) return false;
  if (approval.consumedAt !== null) return false;
  const candidate = actionDigest({ projectId, action, payload });
  const a = Buffer.from(approval.digest, 'hex');
  const b = Buffer.from(candidate, 'hex');
  return a.length === b.length && timingSafeEqual(a, b) && approval.decision?.digest === approval.digest;
}

// An approved action is single-use. Consuming records the execution decision and
// makes every later verification of the same approval fail.
export function consumeApproval(approval, { now = Date.now() } = {}) {
  if (!approval) throw new Error('Approval is not approved');
  if (approval.consumedAt !== null && approval.consumedAt !== undefined) throw new Error('Approval already consumed');
  if (approval.status !== 'approved') throw new Error('Approval is not approved');
  if (now >= approval.expiresAt) throw new Error('Approval expired');
  return Object.freeze({ ...approval, status: 'executed', consumedAt: now });
}

export function appendAuditEvent(previousDigest, event) {
  const body = { previousDigest: previousDigest ?? null, event };
  const digest = createHash('sha256').update(JSON.stringify(body)).digest('hex');
  return Object.freeze({ ...body, digest });
}

export function verifyAuditChain(events) {
  let previous = null;
  for (const item of events) {
    const expected = appendAuditEvent(previous, item.event);
    if (expected.digest !== item.digest || item.previousDigest !== previous) return false;
    previous = item.digest;
  }
  return true;
}

const REDACTED = '[REDACTED]';
const SECRET_KEY_PATTERN = /(pass(word|phrase)?|secret|token|api[-_]?key|credential|authorization|cookie|private[-_]?key)/i;

// Audit payloads and logs must never carry integration credentials or session
// material. Redaction is recursive and key-based, not value-based, so it fails
// closed on any field whose name implies a secret.
export function redactSecrets(value) {
  if (Array.isArray(value)) return value.map(redactSecrets);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = SECRET_KEY_PATTERN.test(key) ? REDACTED : redactSecrets(item);
    }
    return out;
  }
  return value;
}

/**
 * Integration tool policy.
 *
 * `policy` shape:
 * {
 *   integrations: {
 *     github: {
 *       status: 'connected' | 'disconnected' | 'unavailable',
 *       tools: { 'repo.read': { requiresApproval: false } }
 *     }
 *   }
 * }
 *
 * Default deny: an integration that is absent, not connected, or does not list
 * the tool is refused. Connectivity is declared by configuration, never inferred
 * from the presence of a credential or an adapter.
 */
export function evaluateToolCall({ actor, projectId, integration, tool, policy }) {
  if (!actor || typeof actor.subject !== 'string' || !actor.subject) return { allowed: false, reason: 'UNAUTHENTICATED' };
  if (!projectId) return { allowed: false, reason: 'PROJECT_SCOPE_MISMATCH' };
  if (!actor.memberships?.[projectId] || actor.memberships[projectId].status !== 'active') {
    return { allowed: false, reason: 'NO_ACTIVE_MEMBERSHIP' };
  }
  const entry = policy?.integrations?.[integration];
  if (!entry) return { allowed: false, reason: 'INTEGRATION_UNKNOWN' };
  if (entry.status !== 'connected') return { allowed: false, reason: 'INTEGRATION_NOT_CONNECTED' };
  const toolRule = entry.tools?.[tool];
  if (!toolRule) return { allowed: false, reason: 'TOOL_NOT_ALLOWLISTED' };
  if (actor.kind === 'agent' && (toolRule.requiresApproval || toolRule.sensitive)) {
    return { allowed: false, reason: 'HUMAN_APPROVAL_REQUIRED' };
  }
  return { allowed: true, reason: 'PERMITTED' };
}

// Idempotency keys make retries safe: the first reservation wins, and a second
// reservation of the same key is refused rather than re-executed.
export function createIdempotencyStore() {
  const records = new Map();
  return {
    reserve(key) {
      if (typeof key !== 'string' || !key) throw new TypeError('Idempotency key required');
      const existing = records.get(key);
      if (existing) return { accepted: false, reason: 'IDEMPOTENCY_CONFLICT', result: existing.result };
      records.set(key, { state: 'reserved', result: null });
      return { accepted: true, reason: 'RESERVED' };
    },
    complete(key, result) {
      const record = records.get(key);
      if (!record) throw new Error('Unknown idempotency key');
      records.set(key, { state: 'completed', result });
      return true;
    },
    get(key) {
      return records.get(key) ?? null;
    }
  };
}

// Session state is explicit so a revoked session cannot be treated as merely
// stale, and revocation never upgrades project permissions.
export function evaluateSession({ session, now = Date.now() }) {
  if (!session || typeof session.subject !== 'string' || !session.subject) return { valid: false, reason: 'UNAUTHENTICATED' };
  if (session.revokedAt !== null && session.revokedAt !== undefined && session.revokedAt <= now) {
    return { valid: false, reason: 'SESSION_REVOKED' };
  }
  if (!Number.isFinite(session.expiresAt) || session.expiresAt <= now) return { valid: false, reason: 'SESSION_EXPIRED' };
  return { valid: true, reason: 'ACTIVE', subject: session.subject };
}
