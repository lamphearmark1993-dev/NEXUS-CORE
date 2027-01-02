import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeApproval, createApproval, decideApproval, verifyApproval,
  evaluateToolCall, createIdempotencyStore, evaluateSession, redactSecrets
} from '../packages/policy/index.mjs';

const owner = { subject: 'owner-1', kind: 'human', memberships: { p1: { status: 'active', permissions: ['task.read'] } } };
const agent = { subject: 'agent-1', kind: 'agent', memberships: { p1: { status: 'active', permissions: ['task.read'] } } };

const policy = {
  integrations: {
    github: {
      status: 'connected',
      tools: {
        'repo.read': { requiresApproval: false },
        'repo.merge': { requiresApproval: true }
      }
    },
    drive: { status: 'disconnected', tools: { 'file.read': { requiresApproval: false } } }
  }
};

test('integration tools are default deny', () => {
  assert.equal(evaluateToolCall({ actor: owner, projectId: 'p1', integration: 'github', tool: 'repo.read', policy }).allowed, true);
  assert.equal(evaluateToolCall({ actor: owner, projectId: 'p1', integration: 'github', tool: 'repo.delete', policy }).reason, 'TOOL_NOT_ALLOWLISTED');
  assert.equal(evaluateToolCall({ actor: owner, projectId: 'p1', integration: 'unknown', tool: 'repo.read', policy }).reason, 'INTEGRATION_UNKNOWN');
  assert.equal(evaluateToolCall({ actor: owner, projectId: 'p1', integration: 'drive', tool: 'file.read', policy }).reason, 'INTEGRATION_NOT_CONNECTED');
});

test('disconnected integrations stay refused even with a valid adapter', () => {
  const disconnected = { integrations: { github: { status: 'unavailable', tools: { 'repo.read': { requiresApproval: false } } } } };
  assert.equal(evaluateToolCall({ actor: owner, projectId: 'p1', integration: 'github', tool: 'repo.read', policy: disconnected }).reason, 'INTEGRATION_NOT_CONNECTED');
});

test('agent cannot call approval-gated integration tools', () => {
  assert.equal(evaluateToolCall({ actor: agent, projectId: 'p1', integration: 'github', tool: 'repo.merge', policy }).reason, 'HUMAN_APPROVAL_REQUIRED');
  assert.equal(evaluateToolCall({ actor: owner, projectId: 'p1', integration: 'github', tool: 'repo.merge', policy }).allowed, true);
});

test('integration calls require active project membership', () => {
  assert.equal(evaluateToolCall({ actor: owner, projectId: 'p2', integration: 'github', tool: 'repo.read', policy }).reason, 'NO_ACTIVE_MEMBERSHIP');
  assert.equal(evaluateToolCall({ actor: null, projectId: 'p1', integration: 'github', tool: 'repo.read', policy }).reason, 'UNAUTHENTICATED');
});

test('approved action is consumable only once', () => {
  const approval = createApproval({ id: 'a3', projectId: 'p1', requester: 'agent-1', action: 'purchase.commit', payload: { amount: 10 }, expiresAt: Date.now() + 60_000, idempotencyKey: 'k3' });
  const approved = decideApproval(approval, { actor: { subject: 'owner-1', kind: 'human' }, decision: 'approved' });
  const executed = consumeApproval(approved);
  assert.equal(executed.status, 'executed');
  assert.throws(() => consumeApproval(executed), /already consumed/);
  assert.equal(verifyApproval(executed, { projectId: 'p1', action: 'purchase.commit', payload: { amount: 10 } }), false);
});

test('duplicate idempotency keys do not re-execute', () => {
  const store = createIdempotencyStore();
  assert.equal(store.reserve('req-1').accepted, true);
  store.complete('req-1', { executed: 'once' });
  const retry = store.reserve('req-1');
  assert.equal(retry.accepted, false);
  assert.equal(retry.reason, 'IDEMPOTENCY_CONFLICT');
  assert.deepEqual(retry.result, { executed: 'once' });
  assert.throws(() => store.reserve(''), /Idempotency key required/);
});

test('revoked and expired sessions are rejected', () => {
  const now = 1_000;
  assert.equal(evaluateSession({ session: { subject: 'owner-1', expiresAt: now + 1, revokedAt: null }, now }).valid, true);
  assert.equal(evaluateSession({ session: { subject: 'owner-1', expiresAt: now + 1, revokedAt: now }, now }).reason, 'SESSION_REVOKED');
  assert.equal(evaluateSession({ session: { subject: 'owner-1', expiresAt: now, revokedAt: null }, now }).reason, 'SESSION_EXPIRED');
  assert.equal(evaluateSession({ session: null, now }).reason, 'UNAUTHENTICATED');
});

test('audit payload redaction removes credential material at any depth', () => {
  const redacted = redactSecrets({
    action: 'repo.merge',
    apiKey: 'sk-live-123',
    nested: { authorization: 'Bearer abc', items: [{ refreshToken: 't', keep: 'visible' }] }
  });
  assert.equal(redacted.apiKey, '[REDACTED]');
  assert.equal(redacted.nested.authorization, '[REDACTED]');
  assert.equal(redacted.nested.items[0].refreshToken, '[REDACTED]');
  assert.equal(redacted.nested.items[0].keep, 'visible');
  assert.equal(redacted.action, 'repo.merge');
});
