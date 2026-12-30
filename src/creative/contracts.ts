import { z } from "zod";

export const creativeEngineSchema = z.enum(["unity", "unreal", "blender"]);
export const creativeJobTypeSchema = z.enum([
  "asset_generation",
  "asset_processing",
  "scene_generation",
  "game_scaffold",
  "engine_operation",
  "build",
  "qa",
  "repair",
  "export"
]);

export const creativeBriefSchema = z.object({
  title: z.string().trim().min(1).max(160),
  goal: z.string().trim().min(1).max(12_000),
  engine: creativeEngineSchema.optional(),
  engineVersion: z.string().trim().min(1).max(80).optional(),
  platforms: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
  genre: z.string().trim().max(120).optional(),
  artDirection: z.string().trim().max(4_000).optional(),
  mechanics: z.array(z.string().trim().min(1).max(500)).max(100).default([]),
  constraints: z.array(z.string().trim().min(1).max(500)).max(100).default([]),
  references: z.array(z.object({
    kind: z.enum(["image", "text", "url", "asset"]),
    value: z.string().trim().min(1).max(2_000)
  }).strict()).max(30).default([]),
  performance: z.object({
    targetFps: z.number().int().min(15).max(360).optional(),
    maxMemoryMiB: z.number().int().min(256).max(262_144).optional(),
    maxPackageMiB: z.number().int().min(10).max(1_048_576).optional()
  }).strict().default({}),
  budgetLimitUsd: z.number().min(0).max(100_000).optional(),
  allowExternalProviders: z.boolean().default(false)
}).strict();

export const creativeJobRequestSchema = z.object({
  briefId: z.string().uuid().optional(),
  jobType: creativeJobTypeSchema,
  input: z.record(z.unknown()).default({}),
  priority: z.number().int().min(0).max(100).default(50),
  maxAttempts: z.number().int().min(1).max(5).default(3)
}).strict();

export const creativeJobStatusSchema = z.enum([
  "queued", "planning", "waiting_approval", "running", "succeeded", "failed", "cancelled"
]);

export const creativeAssetMetadataSchema = z.object({
  format: z.string().trim().min(1).max(40).optional(),
  polygonCount: z.number().int().nonnegative().optional(),
  vertexCount: z.number().int().nonnegative().optional(),
  textureDimensions: z.array(z.number().int().positive()).max(3).optional(),
  uvChannels: z.number().int().min(0).max(16).optional(),
  materialSlots: z.number().int().min(0).max(256).optional(),
  scale: z.tuple([z.number(), z.number(), z.number()]).optional(),
  engineImportProfile: z.string().trim().max(120).optional()
}).strict();

export type CreativeBrief = z.infer<typeof creativeBriefSchema>;
export type CreativeJobRequest = z.infer<typeof creativeJobRequestSchema>;
export type CreativeJobStatus = z.infer<typeof creativeJobStatusSchema>;
export type CreativeEngine = z.infer<typeof creativeEngineSchema>;
export type CreativeJobType = z.infer<typeof creativeJobTypeSchema>;
