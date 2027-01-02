import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SENSITIVE_ACTIONS, authorize, actionDigest, createApproval, decideApproval,
  verifyApproval, consumeApproval, appendAuditEvent, verifyAuditChain,
  evaluateToolCall, createIdempotencyStore, redactSecrets
} from '../packages/policy/index.mjs';

// Deterministic pseudo-random generator so failures reproduce exactly.
function makeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const random = makeRandom(20270101);
const pick = (items) => items[Math.floor(random() * items.length)];

test('invariant: no agent is ever authorized for a sensitive action', () => {
  const actions = [...SENSITIVE_ACTIONS, 'task.read', 'task.write', 'repo.read'];
  for (let i = 0; i < 500; i += 1) {
    const actor = {
      subject: `agent-${i}`,
      kind: 'agent',
      memberships: { p1: { status: 'active', permissions: ['*'] } }
    };
    const action = pick(actions);
    const result = authorize({ actor, projectId: 'p1', action });
    if (SENSITIVE_ACTIONS.has(action)) {
      assert.equal(result.allowed, false, `agent allowed ${action}`);
      assert.equal(result.reason, 'HUMAN_APPROVAL_REQUIRED');
    } else {
      assert.equal(result.allowed, true, `agent refused ${action}`);
    }
  }
});

test('invariant: absent or inactive membership never authorizes', () => {
  for (let i = 0; i < 200; i += 1) {
    const status = pick(['revoked', 'invited', undefined]);
    const actor = {
      subject: `subject-${i}`,
      kind: 'human',
      memberships: status === undefined ? {} : { p1: { status, permissions: ['*'] } }
    };
    const result = authorize({ actor, projectId: 'p1', action: 'task.read' });
    assert.equal(result.allowed, false);
    assert.equal(result.reason, 'NO_ACTIVE_MEMBERSHIP');
  }
});

test('invariant: payload changes always change the digest', () => {
  const seen = new Map();
  for (let i = 0; i < 300; i += 1) {
    const payload = { amount: i, currency: pick(['USD', 'EUR', 'GBP']), note: `n${i}` };
    const digest = actionDigest({ projectId: 'p1', action: 'purchase.commit', payload });
    assert.match(digest, /^[a-f0-9]{64}$/);
    assert.equal(seen.has(digest), false, 'digest collision');
    seen.set(digest, payload);
  }
});

test('invariant: an approval never verifies against a substituted payload', () => {
  for (let i = 0; i < 50; i += 1) {
    const payload = { amount: 10 + i, currency: 'USD' };
    const approval = decideApproval(
      createApproval({
        id: `ap-${i}`, projectId: 'p1', requester: 'agent-1', action: 'purchase.commit',
        payload, expiresAt: Date.now() + 60_000, idempotencyKey: `key-${i}`
      }),
      { actor: { subject: 'owner-1', kind: 'human' }, decision: 'approved' }
    );
    assert.equal(verifyApproval(approval, { projectId: 'p1', action: 'purchase.commit', payload }), true);
    assert.equal(
      verifyApproval(approval, { projectId: 'p1', action: 'purchase.commit', payload: { ...payload, amount: payload.amount + 1 } }),
      false
    );
    assert.equal(
      verifyApproval(approval, { projectId: 'p2', action: 'purchase.commit', payload }),
      false
    );
  }
});

test('invariant: an executed approval is never executable again', () => {
  for (let i = 0; i < 10; i += 1) {
    const payload = { amount: 1 };
    const approval = decideApproval(
      createApproval({
        id: `once-${i}`, projectId: 'p1', requester: 'agent-1', action: 'deployment.production',
        payload, expiresAt: Date.now() + 60_000, idempotencyKey: `once-key-${i}`
      }),
      { actor: { subject: 'owner-1', kind: 'human' }, decision: 'approved' }
    );
    const executed = consumeApproval(approval);
    assert.equal(verifyApproval(executed, { projectId: 'p1', action: 'deployment.production', payload }), false);
    assert.throws(() => consumeApproval(executed), /already consumed/);
  }
});

test('invariant: audit chain detects any single-event alteration', () => {
  const events = [];
  let previous = null;
  for (let i = 0; i < 25; i += 1) {
    const entry = appendAuditEvent(previous, { type: 'task.updated', seq: i });
    events.push(entry);
    previous = entry.digest;
  }
  assert.equal(verifyAuditChain(events), true);
  for (let i = 0; i < events.length; i += 1) {
    const tampered = events.map((entry, index) =>
      index === i ? { ...entry, event: { ...entry.event, seq: entry.event.seq + 1000 } } : entry
    );
    assert.equal(verifyAuditChain(tampered), false, `alteration at ${i} undetected`);
  }
  assert.equal(verifyAuditChain(events.slice(0, -1).concat([{ ...events.at(-1), digest: 'f'.repeat(64) }])), false);
});

test('invariant: tool calls never pass on an unknown integration or unlisted tool', () => {
  const policy = {
    integrations: {
      github: { status: 'connected', tools: { 'repo.read': { requiresApproval: false } } }
    }
  };
  const actor = { subject: 'owner-1', kind: 'human', memberships: { p1: { status: 'active', permissions: ['*'] } } };
  const tools = ['repo.read', 'repo.write', 'repo.merge', 'repo.delete', 'admin.everything'];
  for (const tool of tools) {
    const result = evaluateToolCall({ actor, projectId: 'p1', integration: 'github', tool, policy });
    assert.equal(result.allowed, tool === 'repo.read', `unexpected decision for ${tool}`);
  }
  for (const integration of ['', 'gitlab', 'GitHub', 'github ']) {
    const result = evaluateToolCall({ actor, projectId: 'p1', integration, tool: 'repo.read', policy });
    assert.equal(result.allowed, false, `unexpected decision for integration ${JSON.stringify(integration)}`);
  }
});

test('invariant: repeated idempotency keys never execute twice', () => {
  const store = createIdempotencyStore();
  let executions = 0;
  for (let i = 0; i < 100; i += 1) {
    const key = `key-${i % 10}`;
    const reservation = store.reserve(key);
    if (reservation.accepted) {
      executions += 1;
      store.complete(key, { executions });
    }
  }
  assert.equal(executions, 10);
});

test('invariant: redaction removes every secret-shaped key at any depth', () => {
  const secretKeys = ['apiKey', 'api_key', 'secret', 'clientSecret', 'password', 'refreshToken', 'authorization', 'private_key', 'cookie'];
  for (const key of secretKeys) {
    const payload = { wrapper: { list: [{ [key]: 'value' }] } };
    const redacted = redactSecrets(payload);
    assert.equal(redacted.wrapper.list[0][key], '[REDACTED]', `${key} not redacted`);
  }
  assert.equal(redactSecrets({ keep: 'visible' }).keep, 'visible');
});

test('invariant: approval cannot be self-approved regardless of role label', () => {
  const approval = createApproval({
    id: 'self', projectId: 'p1', requester: 'owner-1', action: 'finance.commit',
    payload: { amount: 1 }, expiresAt: Date.now() + 60_000, idempotencyKey: 'self-key'
  });
  for (const kind of ['human', 'agent', 'service']) {
    assert.throws(
      () => decideApproval(approval, { actor: { subject: 'owner-1', kind }, decision: 'approved' }),
      /cannot approve|Human decision-maker/
    );
  }
});
