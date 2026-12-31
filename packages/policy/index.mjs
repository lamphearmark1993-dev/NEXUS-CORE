import { createHash, timingSafeEqual } from 'node:crypto';

const SENSITIVE_ACTIONS = new Set([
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
    expiresAt, idempotencyKey, status: 'pending', decision: null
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
  const candidate = actionDigest({ projectId, action, payload });
  const a = Buffer.from(approval.digest, 'hex');
  const b = Buffer.from(candidate, 'hex');
  return a.length === b.length && timingSafeEqual(a, b) && approval.decision?.digest === approval.digest;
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
