import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  process.env.NODE_ENV = "test";
  process.env.OIDC_ISSUER_URL = "https://issuer.example.test/";
  process.env.OIDC_AUDIENCE = "nexus-test";
  process.env.OIDC_JWKS_URL = "https://issuer.example.test/.well-known/jwks.json";
  process.env.DATABASE_URL = "postgresql://nexus_test:unused@127.0.0.1:5432/nexus_test";
});

const { GeminiProvider } = await import("../../src/ai/gemini.js");

describe("GeminiProvider", () => {
  it("rejects empty input before making a provider request", async () => {
    const provider = new GeminiProvider("test-key", "test-model");
    await expect(provider.generateText({ input: "   " })).rejects.toThrow("Input must not be empty");
  });

  it("rejects oversized input before making a provider request", async () => {
    const provider = new GeminiProvider("test-key", "test-model");
    await expect(provider.generateText({ input: "x".repeat(50_001) })).rejects.toThrow("character limit");
  });
});
