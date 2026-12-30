import { describe, expect, it } from "vitest";
import { onionWebsiteInputSchema, onionWebsiteReviewSchema, onionSearchQuerySchema } from "../../src/tor/contracts.js";

const validEntry = {
  url: `http://${"a".repeat(56)}.onion/`,
  title: "Privacy documentation",
  summary: "Public documentation about privacy tools.",
  category: "documentation",
  discoveryMethod: "user_submitted"
};

describe("NEXUS Tor directory contracts", () => {
  it("accepts v3 onion hostnames and defaults the language", () => {
    const parsed = onionWebsiteInputSchema.parse(validEntry);
    expect(parsed.language).toBe("und");
    expect(parsed.url).toContain(".onion");
  });

  it("rejects clearnet, v2 onion, credential-bearing, and nonstandard-port URLs", () => {
    expect(onionWebsiteInputSchema.safeParse({ ...validEntry, url: "https://example.com" }).success).toBe(false);
    expect(onionWebsiteInputSchema.safeParse({ ...validEntry, url: `http://${"a".repeat(16)}.onion` }).success).toBe(false);
    expect(onionWebsiteInputSchema.safeParse({ ...validEntry, url: `http://user:pass@${"a".repeat(56)}.onion` }).success).toBe(false);
    expect(onionWebsiteInputSchema.safeParse({ ...validEntry, url: `http://${"a".repeat(56)}.onion:8080` }).success).toBe(false);
  });

  it("requires human review payload notes", () => {
    expect(onionWebsiteReviewSchema.safeParse({ status: "approved", reviewNote: "Checked against trusted source" }).success).toBe(true);
    expect(onionWebsiteReviewSchema.safeParse({ status: "approved", reviewNote: "" }).success).toBe(false);
  });

  it("bounds search queries and result limits", () => {
    expect(onionSearchQuerySchema.parse({ q: "privacy", limit: "10" }).limit).toBe(10);
    expect(onionSearchQuerySchema.safeParse({ limit: 1000 }).success).toBe(false);
  });
});
