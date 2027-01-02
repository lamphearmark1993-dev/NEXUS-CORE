// Tests that concurrent chat turns cannot interleave the stored transcript.
// Run: node --test tests/agent/chat-order.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startServer, killAll } from "./all.mjs";

let srv;
before(async () => { srv = await startServer({}); });
after(() => killAll());

test("concurrent chat turns keep the transcript in strict user/assistant order", async () => {
  const sends = ["first", "second", "third"].map((message) =>
    srv.api("/api/chat", { method: "POST", body: JSON.stringify({ message }) })
  );
  const results = await Promise.all(sends);
  for (const r of results) assert.equal(r.status, 200, JSON.stringify(r.body));

  const history = await srv.api("/api/chat");
  assert.equal(history.status, 200);
  assert.deepEqual(
    history.body.map((m) => m.role),
    ["user", "assistant", "user", "assistant", "user", "assistant"],
    "transcript interleaved"
  );
  assert.deepEqual(
    history.body.filter((m) => m.role === "user").map((m) => m.content),
    ["first", "second", "third"],
    "user messages arrived out of order"
  );
});

test("a fast burst of sends each get their own reply", async () => {
  const sends = Array.from({ length: 6 }, (_, i) =>
    srv.api("/api/chat", { method: "POST", body: JSON.stringify({ message: `burst-${i}` }) })
  );
  const results = await Promise.all(sends);
  for (const r of results) assert.equal(r.status, 200);
  for (const r of results) assert.equal(typeof r.body.reply, "string");
  for (const r of results) assert.ok(Array.isArray(r.body.changes), "changes must be an array");

  const history = await srv.api("/api/chat");
  const roles = history.body.map((m) => m.role);
  for (let i = 0; i < roles.length; i += 1) {
    assert.equal(roles[i], i % 2 === 0 ? "user" : "assistant", `out of order at ${i}`);
  }
});

test("an invalid chat body is rejected without corrupting the transcript", async () => {
  const before = await srv.api("/api/chat");
  const bad = await srv.api("/api/chat", { method: "POST", body: JSON.stringify({ message: "" }) });
  assert.equal(bad.status, 400);
  const after = await srv.api("/api/chat");
  assert.equal(after.body.length, before.body.length);
});
