import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateToolCall } from '../packages/policy/index.mjs';

const registry = JSON.parse(
  readFileSync(new URL('../docs/integrations/integration-registry.json', import.meta.url), 'utf8')
);

const ALLOWED_STATUS = new Set(['connected', 'disconnected', 'unavailable']);
const owner = {
  subject: 'owner-1',
  kind: 'human',
  memberships: { p1: { status: 'active', permissions: ['task.read'] } }
};

test('every declared integration carries the required evidence fields', () => {
  assert.ok(Array.isArray(registry.integrations) && registry.integrations.length > 0);
  for (const entry of registry.integrations) {
    assert.match(entry.id, /^[a-z0-9_]+$/, `bad id: ${entry.id}`);
    assert.ok(entry.name, `missing name: ${entry.id}`);
    assert.ok(entry.category, `missing category: ${entry.id}`);
    assert.ok(ALLOWED_STATUS.has(entry.status), `bad status: ${entry.id}`);
    assert.equal(typeof entry.evidence, 'string', `missing evidence: ${entry.id}`);
    assert.ok(entry.evidence.length > 0, `empty evidence: ${entry.id}`);
    assert.ok(Array.isArray(entry.sensitiveOperations), `missing sensitiveOperations: ${entry.id}`);
  }
});

test('no integration is claimed as wired into a NEXUS service', () => {
  for (const entry of registry.integrations) {
    assert.equal(entry.adapter, false, `unexpected adapter claim: ${entry.id}`);
  }
});

test('integrations outside the verified set are declared unavailable, not connected', () => {
  const byId = new Map(registry.integrations.map((entry) => [entry.id, entry]));
  assert.equal(byId.get('github').status, 'connected');
  assert.equal(byId.get('google_gmail').status, 'unavailable');
  assert.equal(byId.get('google_calendar').status, 'unavailable');
});

test('policy refuses tools on integrations the registry marks unavailable', () => {
  const policy = {
    integrations: Object.fromEntries(
      registry.integrations.map((entry) => [
        entry.id,
        {
          status: entry.status,
          tools: Object.fromEntries(
            entry.sensitiveOperations.map((op) => [op, { requiresApproval: true }])
          )
        }
      ])
    )
  };
  assert.equal(
    evaluateToolCall({ actor: owner, projectId: 'p1', integration: 'google_gmail', tool: 'message.send', policy }).reason,
    'INTEGRATION_NOT_CONNECTED'
  );
  assert.equal(
    evaluateToolCall({ actor: owner, projectId: 'p1', integration: 'github', tool: 'repo.merge', policy }).allowed,
    true
  );
});
