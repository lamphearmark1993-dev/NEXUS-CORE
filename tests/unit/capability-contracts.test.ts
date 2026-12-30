import { describe, expect, it } from "vitest";
import {
  capabilityPackManifestSchema,
  upstreamSourceManifestSchema
} from "../../src/capabilities/contracts.js";

const approvedSource = {
  canonicalUrl: "https://github.com/example/project",
  hostingPlatform: "github",
  repositoryName: "example/project",
  immutableRevision: "a".repeat(40),
  licenseSpdx: "MIT",
  licenseTextSha256: "a".repeat(64),
  licenseReviewStatus: "approved",
  securityReviewStatus: "approved"
} as const;

describe("NEXUS capability registry contracts", () => {
  it("requires immutable source revisions and HTTPS upstream URLs", () => {
    expect(upstreamSourceManifestSchema.safeParse(approvedSource).success).toBe(true);
    expect(upstreamSourceManifestSchema.safeParse({ ...approvedSource, immutableRevision: "a".repeat(40) }).success).toBe(true);
    expect(upstreamSourceManifestSchema.safeParse({ ...approvedSource, canonicalUrl: "http://example.com" }).success).toBe(false);
  });

  it("requires license evidence before a source can be marked approved", () => {
    expect(upstreamSourceManifestSchema.safeParse({
      ...approvedSource, licenseTextSha256: undefined
    }).success).toBe(false);
  });

  it("defaults new capability packs to safe sandbox and network settings", () => {
    const parsed = capabilityPackManifestSchema.parse({
      capabilityId: "ai.local-inference",
      name: "Local inference adapter",
      domain: "ai_reasoning",
      description: "Adapter for local model inference.",
      version: "0.1.0",
      integrationMode: "provider_adapter",
      sources: [approvedSource]
    });
    expect(parsed.sandboxRequired).toBe(true);
    expect(parsed.networkPolicy).toBe("deny_by_default");
    expect(parsed.lifecycleStatus).toBe("discovered");
  });

  it("blocks production eligibility without SBOM, test evidence, and reviewed sources", () => {
    expect(capabilityPackManifestSchema.safeParse({
      capabilityId: "ai.production-adapter",
      name: "Production adapter",
      domain: "ai_reasoning",
      description: "A tested adapter.",
      version: "1.0.0",
      integrationMode: "provider_adapter",
      lifecycleStatus: "production_eligible",
      sources: [approvedSource]
    }).success).toBe(false);
    expect(capabilityPackManifestSchema.safeParse({
      capabilityId: "ai.production-adapter",
      name: "Production adapter",
      domain: "ai_reasoning",
      description: "A tested adapter.",
      version: "1.0.0",
      integrationMode: "provider_adapter",
      lifecycleStatus: "production_eligible",
      sources: [approvedSource],
      sbomSha256: "b".repeat(64),
      testEvidenceRefs: ["https://ci.example.test/runs/1"]
    }).success).toBe(true);
  });

  it("rejects contradictory rejected integration states", () => {
    expect(capabilityPackManifestSchema.safeParse({
      capabilityId: "unsafe.example",
      name: "Rejected candidate",
      domain: "security_privacy",
      description: "Rejected test fixture.",
      version: "0.1.0",
      integrationMode: "rejected",
      lifecycleStatus: "verified",
      sources: [approvedSource]
    }).success).toBe(false);
  });
});
