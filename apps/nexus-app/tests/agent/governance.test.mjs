// Tests for the governance bridge: integration state and the audit trail.
// Run: node --test tests/agent/governance.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startServer, killAll } from "./all.mjs";
import {
  integrationStates, registrySummary, recordAudit, auditTrail, evaluateTokenSession, sensitiveActions
} from "../../src/governance.mjs";

let srv;
before(async () => { srv = await startServer({}); });
after(() => killAll());

test("integration state is served from the shared registry without adapter claims", async () => {
  const r = await srv.api("/api/integrations");
  assert.equal(r.status, 200);
  const ids = r.body.integrations.map((i) => i.integration);
  assert.ok(ids.includes("github"));
  assert.ok(ids.includes("google_drive"));
  assert.ok(ids.includes("google_gmail"));
  for (const entry of r.body.integrations) {
    assert.equal(entry.adapter, false, `${entry.integration} claims an adapter`);
    assert.ok(["connected", "unavailable", "disconnected"].includes(entry.status));
  }
  assert.equal(r.body.summary.wiredAdapters, 0);
  assert.equal(r.body.integrations.find((i) => i.integration === "google_gmail").status, "unavailable");
});

test("the integrations route requires a session", async () => {
  const r = await fetch(`${srv.base}/api/integrations`);
  assert.equal(r.status, 401);
});

test("deleting a task writes a verifiable audit record", async () => {
  const created = await srv.api("/api/tasks", {
    method: "POST", body: JSON.stringify({ project_id: "worldsphere", title: "audit probe" })
  });
  assert.equal(created.status, 201);
  const del = await srv.api(`/api/tasks/${created.body.id}`, { method: "DELETE" });
  assert.equal(del.status, 200);

  const audit = await srv.api("/api/audit");
  assert.equal(audit.status, 200);
  assert.equal(audit.body.verified, true);
  const event = audit.body.events.find((e) => e.type === "task.deleted" && e.target?.id === created.body.id);
  assert.ok(event, "missing task.deleted audit event");
  assert.equal(event.payload.title, "audit probe");
  assert.match(event.digest, /^[a-f0-9]{64}$/);
});

test("audit chain detects tampering with a stored record", () => {
  const db = {};
  recordAudit(db, { type: "task.deleted", target: { kind: "task", id: "t1" }, payload: { title: "a" } });
  recordAudit(db, { type: "vm.started", target: { kind: "vm", id: "v1" } });
  assert.equal(auditTrail(db).verified, true);
  db.audit[0].event.payload.title = "altered";
  assert.equal(auditTrail(db).verified, false);
});

test("audit payloads never carry credential-shaped fields", () => {
  const db = {};
  const record = recordAudit(db, {
    type: "integration.call",
    payload: { apiKey: "sk-live-1", nested: { authorization: "Bearer x", keep: "visible" } }
  });
  assert.equal(record.event.payload.apiKey, "[REDACTED]");
  assert.equal(record.event.payload.nested.authorization, "[REDACTED]");
  assert.equal(record.event.payload.nested.keep, "visible");
  assert.ok(!JSON.stringify(auditTrail(db).events).includes("sk-live-1"));
});

test("session evaluation rejects expired and revoked sessions", () => {
  assert.equal(evaluateTokenSession({ sub: "owner", exp: Date.now() + 60_000 }).valid, true);
  assert.equal(evaluateTokenSession({ sub: "owner", exp: Date.now() - 1 }).reason, "SESSION_EXPIRED");
  assert.equal(evaluateTokenSession({ sub: "owner", exp: Date.now() + 60_000, revokedAt: Date.now() }).reason, "SESSION_REVOKED");
  assert.equal(evaluateTokenSession(null).reason, "UNAUTHENTICATED");
});

test("gated action vocabulary is non-empty and stable", () => {
  const actions = sensitiveActions();
  assert.ok(actions.includes("purchase.commit"));
  assert.ok(actions.includes("deployment.production"));
  assert.equal(actions.length, new Set(actions).size);
});

test("registry summary counts match the declared entries", () => {
  const summary = registrySummary();
  const entries = integrationStates();
  assert.equal(summary.total, entries.length);
  assert.equal(summary.counts.connected + summary.counts.unavailable + summary.counts.disconnected, entries.length);
  assert.ok(summary.counts.unavailable >= 2);
});
