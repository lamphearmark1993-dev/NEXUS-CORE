import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMongoState, DOC_LIMIT_BYTES } from '../mongodb/mongoState.js';
import { initSentry, withSentry } from '../sentry/sentry.js';

// Minimal in-memory stand-in for MongoClient so the adapter is tested without a cluster.
class FakeClient {
  static store = new Map();
  constructor(uri, opts) { this.uri = uri; this.opts = opts; }
  async connect() { if (this.uri.includes('bad')) throw new Error('auth failed'); }
  db() {
    const s = FakeClient.store;
    return {
      collection: () => ({
        findOne: async (q) => s.get(q._id) || null,
        updateOne: async (q, u, o) => { assert.equal(o.upsert, true); s.set(q._id, { _id: q._id, ...u.$set }); },
      }),
      command: async () => ({ ok: 1 }),
    };
  }
  async close() {}
}

test('mongo store is disabled without MONGODB_URI', async () => {
  assert.equal(await createMongoState({ uri: '' }), null);
});

test('mongo store round-trips the workspace document', async () => {
  const m = await createMongoState({ uri: 'mongodb+srv://x', MongoClient: FakeClient });
  assert.equal(m.kind, 'mongodb');
  assert.equal(await m.load(), null);
  const ws = { projects: [{ id: 'rollforge' }], tasks: [{ id: 't1' }], chat: [], docs: [] };
  await m.save(ws);
  assert.deepEqual(await m.load(), ws);
  assert.ok(await m.ping());
});

test('mongo store falls back (returns null) when the cluster is unreachable', async () => {
  const errs = [];
  const m = await createMongoState({ uri: 'mongodb+srv://bad', MongoClient: FakeClient, log: { error: (...a) => errs.push(a.join(' ')) } });
  assert.equal(m, null);
  assert.match(errs[0], /file storage/);
});

test('mongo store refuses documents over the 16 MB limit', async () => {
  const m = await createMongoState({ uri: 'mongodb+srv://x', MongoClient: FakeClient });
  await assert.rejects(m.save({ blob: 'x'.repeat(DOC_LIMIT_BYTES + 10) }), /single-document limit/);
});

test('sentry is a no-op without SENTRY_DSN', () => {
  assert.equal(initSentry({ dsn: '' }), false);
});

test('withSentry reports handler errors and answers 500', async () => {
  const captured = [];
  const sdk = { captureException: (e, ctx) => captured.push([e.message, ctx.extra.url]) };
  const h = withSentry(async () => { throw new Error('boom'); }, { sdk });
  const res = { headersSent: false, writableEnded: false, statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; this.writableEnded = true; } };
  await h({ method: 'GET', url: '/api/tasks?key=secret' }, res);
  assert.deepEqual(captured, [['boom', '/api/tasks']]); // query string (may hold keys) stripped
  assert.equal(res.statusCode, 500);
  assert.match(res.body, /Internal error/);
});
