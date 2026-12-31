import test from 'node:test';
import assert from 'node:assert/strict';
import { authorize, createApproval, decideApproval, verifyApproval, appendAuditEvent, verifyAuditChain } from '../packages/policy/index.mjs';

const owner = { subject: 'owner-1', kind: 'human', memberships: { p1: { status: 'active', permissions: ['task.read', 'task.write', 'purchase.commit'] } } };
const agent = { subject: 'agent-1', kind: 'agent', memberships: { p1: { status: 'active', permissions: ['task.read', 'purchase.commit'] } } };

test('authorization requires active project membership and explicit grant', () => {
  assert.equal(authorize({ actor: owner, projectId: 'p1', action: 'task.read' }).allowed, true);
  assert.equal(authorize({ actor: owner, projectId: 'p1', action: 'task.delete' }).reason, 'PERMISSION_DENIED');
  assert.equal(authorize({ actor: owner, projectId: 'p2', action: 'task.read' }).reason, 'NO_ACTIVE_MEMBERSHIP');
  assert.equal(authorize({ actor: owner, projectId: 'p1', resourceProjectId: 'p2', action: 'task.read' }).reason, 'PROJECT_SCOPE_MISMATCH');
  assert.equal(authorize({ actor: null, projectId: 'p1', action: 'task.read' }).reason, 'UNAUTHENTICATED');
});

test('agent cannot execute sensitive action directly', () => {
  assert.equal(authorize({ actor: agent, projectId: 'p1', action: 'purchase.commit' }).reason, 'HUMAN_APPROVAL_REQUIRED');
});

test('approval binds a human decision to exact payload digest', () => {
  const approval = createApproval({ id: 'a1', projectId: 'p1', requester: 'agent-1', action: 'purchase.commit', payload: { amount: 50, currency: 'USD' }, expiresAt: Date.now() + 60_000, idempotencyKey: 'k1' });
  assert.throws(() => decideApproval(approval, { actor: agent, decision: 'approved' }), /Human decision-maker/);
  assert.throws(() => decideApproval(approval, { actor: { subject: 'agent-1', kind: 'human' }, decision: 'approved' }), /cannot approve/);
  const approved = decideApproval(approval, { actor: { subject: 'owner-1', kind: 'human' }, decision: 'approved' });
  assert.equal(verifyApproval(approved, { projectId: 'p1', action: 'purchase.commit', payload: { amount: 50, currency: 'USD' } }), true);
  assert.equal(verifyApproval(approved, { projectId: 'p1', action: 'purchase.commit', payload: { amount: 500, currency: 'USD' } }), false);
});

test('approval expires and cannot be decided twice', () => {
  const approval = createApproval({ id: 'a2', projectId: 'p1', requester: 'agent-1', action: 'deployment.production', payload: {}, expiresAt: Date.now() + 10_000, idempotencyKey: 'k2' });
  assert.throws(() => decideApproval(approval, { actor: { subject: 'owner-1', kind: 'human' }, decision: 'approved', now: approval.expiresAt }), /expired/);
  const approved = decideApproval(approval, { actor: { subject: 'owner-1', kind: 'human' }, decision: 'approved' });
  assert.throws(() => decideApproval(approved, { actor: { subject: 'owner-1', kind: 'human' }, decision: 'rejected' }), /not pending/);
});

test('audit hash chain detects alteration', () => {
  const one = appendAuditEvent(null, { type: 'task.created', id: 't1' });
  const two = appendAuditEvent(one.digest, { type: 'task.updated', id: 't1' });
  assert.equal(verifyAuditChain([one, two]), true);
  assert.equal(verifyAuditChain([one, { ...two, event: { type: 'task.deleted', id: 't1' } }]), false);
});
