import { describe, expect, it } from "vitest";
import {
  digestApprovalAction,
  digestApprovalRequest,
  normalizeApprovalSummary
} from "../../src/approvals/approval-digest.js";

describe("approval digest", () => {
  it("produces the same digest regardless of object key order", () => {
    const first = normalizeApprovalSummary({ amount: 25, destination: "test", details: { b: 2, a: 1 } });
    const second = normalizeApprovalSummary({ details: { a: 1, b: 2 }, destination: "test", amount: 25 });
    expect(digestApprovalAction("project-1", "payment.proposal", first)).toBe(digestApprovalAction("project-1", "payment.proposal", second));
  });

  it("binds the digest to the action type and summary", () => {
    const summary = normalizeApprovalSummary({ amount: 25, destination: "test" });
    expect(digestApprovalAction("project-1", "payment.proposal", summary)).not.toBe(digestApprovalAction("project-1", "contract.sign", summary));
    expect(digestApprovalAction("project-1", "payment.proposal", summary)).not.toBe(digestApprovalAction("project-2", "payment.proposal", summary));
    expect(digestApprovalAction("project-1", "payment.proposal", summary)).not.toBe(
      digestApprovalAction("project-1", "payment.proposal", normalizeApprovalSummary({ amount: 26, destination: "test" }))
    );
  });

  it("binds expiry to the idempotent proposal digest", () => {
    const summary = normalizeApprovalSummary({ operation: "release" });
    expect(digestApprovalRequest("project-1", "release", summary, "2027-01-01T00:00:00.000Z")).not.toBe(
      digestApprovalRequest("project-1", "release", summary, "2027-01-02T00:00:00.000Z")
    );
  });

  it("rejects secret-like fields", () => {
    expect(() => normalizeApprovalSummary({ apiKey: "do-not-store" })).toThrow(/sensitive/i);
    expect(() => normalizeApprovalSummary({ nested: { refresh_token: "do-not-store" } })).toThrow(/sensitive/i);
    expect(() => normalizeApprovalSummary(JSON.parse('{"__proto__":{"polluted":true}}'))).toThrow(/unsafe/i);
    expect(() => normalizeApprovalSummary({ constructor: "unsafe" })).toThrow(/unsafe/i);
  });

  it("rejects arrays, non-JSON values, and oversized summaries", () => {
    expect(() => normalizeApprovalSummary(["not", "an", "object"])).toThrow(/JSON object/i);
    expect(() => normalizeApprovalSummary({ value: BigInt(1) })).toThrow(/plain JSON/i);
    expect(() => normalizeApprovalSummary({ value: "x".repeat(9_000) })).toThrow(/8 KB/i);
  });
});
