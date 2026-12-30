import { describe, expect, it } from "vitest";
import {
  creativeAssetMetadataSchema,
  creativeBriefSchema,
  creativeEngineSchema,
  creativeJobRequestSchema,
  creativeJobStatusSchema
} from "../../src/creative/contracts.js";

describe("NEXUS Creative Studio contracts", () => {
  it("accepts a natural-language game brief and applies safe defaults", () => {
    const parsed = creativeBriefSchema.parse({
      title: "Island Survival",
      goal: "Create a third-person survival game on a large island."
    });
    expect(parsed.platforms).toEqual([]);
    expect(parsed.mechanics).toEqual([]);
    expect(parsed.references).toEqual([]);
    expect(parsed.allowExternalProviders).toBe(false);
  });

  it("rejects unknown brief fields and oversized reference collections", () => {
    expect(() => creativeBriefSchema.parse({
      title: "Test",
      goal: "Test",
      apiKey: "should-not-be-accepted"
    })).toThrow();
    expect(() => creativeBriefSchema.parse({
      title: "Test",
      goal: "Test",
      references: Array.from({ length: 31 }, () => ({ kind: "text", value: "reference" }))
    })).toThrow();
  });

  it("bounds project engine and performance settings", () => {
    expect(creativeBriefSchema.parse({
      title: "Demo",
      goal: "Create a demo scene.",
      engine: "unity",
      performance: { targetFps: 60, maxMemoryMiB: 4096 }
    }).engine).toBe("unity");
    expect(() => creativeBriefSchema.parse({
      title: "Demo",
      goal: "Create a demo scene.",
      performance: { targetFps: 1000 }
    })).toThrow();
    expect(() => creativeEngineSchema.parse("godot")).toThrow();
  });

  it("validates bounded and typed job requests", () => {
    expect(creativeJobRequestSchema.parse({
      jobType: "asset_generation",
      input: { prompt: "A stylized oak tree" }
    }).maxAttempts).toBe(3);
    expect(() => creativeJobRequestSchema.parse({
      jobType: "run_shell_command",
      input: {}
    })).toThrow();
    expect(() => creativeJobRequestSchema.parse({
      jobType: "build",
      maxAttempts: 100,
      input: {}
    })).toThrow();
  });

  it("validates asset metadata and job lifecycle states", () => {
    expect(creativeAssetMetadataSchema.parse({ polygonCount: 12000, uvChannels: 1 }).polygonCount).toBe(12000);
    expect(() => creativeAssetMetadataSchema.parse({ polygonCount: -1 })).toThrow();
    expect(creativeJobStatusSchema.parse("waiting_approval")).toBe("waiting_approval");
    expect(() => creativeJobStatusSchema.parse("done")).toThrow();
  });
});
