import { z } from "zod";

export const sourceIntakeStatusSchema = z.enum([
  "discovered", "metadata_incomplete", "license_review_required",
  "security_review_required", "evaluation_queued", "sandbox_evaluated",
  "approved_for_integration", "integrated_unverified", "verified",
  "production_eligible", "blocked", "deprecated"
]);

export const integrationModeSchema = z.enum([
  "native", "pinned_dependency", "isolated_service", "provider_adapter",
  "reference_only", "rejected"
]);

const httpsUrl = z.string().url().refine(value => value.startsWith("https://"), {
  message: "Only HTTPS source URLs are accepted"
});

export const upstreamSourceManifestSchema = z.object({
  canonicalUrl: httpsUrl,
  hostingPlatform: z.enum(["github", "gitlab", "codeberg", "official_forge", "vendor", "other"]),
  repositoryName: z.string().trim().min(1).max(200),
  immutableRevision: z.string().trim().min(7).max(128).regex(/^[A-Za-z0-9._/-]+$/),
  releaseTag: z.string().trim().max(128).optional(),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  licenseSpdx: z.string().trim().min(1).max(120).optional(),
  licenseTextSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  licenseReviewStatus: z.enum(["pending", "approved", "restricted", "rejected", "unknown"]).default("pending"),
  archived: z.boolean().default(false),
  securityReviewStatus: z.enum(["pending", "approved", "findings", "blocked"]).default("pending"),
  attributionRequired: z.boolean().default(true)
}).strict().superRefine((value, ctx) => {
  if (value.licenseReviewStatus === "approved" && (!value.licenseSpdx || !value.licenseTextSha256)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["licenseTextSha256"], message: "Approved license review requires SPDX identifier and license text hash" });
  }
});

export const capabilityPackManifestSchema = z.object({
  capabilityId: z.string().trim().regex(/^[a-z][a-z0-9_.-]{2,119}$/),
  name: z.string().trim().min(1).max(160),
  domain: z.enum([
    "ai_reasoning", "knowledge_data", "software_engineering", "os_console",
    "creative_media", "automation", "security_privacy", "analytics_science",
    "infrastructure", "business_operations"
  ]),
  description: z.string().trim().min(1).max(4000),
  version: z.string().regex(/^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(-[0-9A-Za-z.-]+)?$/),
  integrationMode: integrationModeSchema,
  lifecycleStatus: sourceIntakeStatusSchema.default("discovered"),
  sources: z.array(upstreamSourceManifestSchema).min(1).max(30),
  dependencyIds: z.array(z.string().trim().min(3).max(120)).max(200).default([]),
  supportedArchitectures: z.array(z.enum(["x86_64", "aarch64", "armv7", "riscv64", "wasm32", "any"])).max(20).default([]),
  requiredScopes: z.array(z.string().trim().min(1).max(160)).max(50).default([]),
  networkPolicy: z.enum(["deny_by_default", "allowlisted", "unrestricted_requires_exception"]).default("deny_by_default"),
  sandboxRequired: z.boolean().default(true),
  sbomSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  threatModelRef: z.string().trim().max(500).optional(),
  testEvidenceRefs: z.array(z.string().url()).max(100).default([]),
  benchmarkEvidenceRefs: z.array(z.string().url()).max(100).default([]),
  knownLimitations: z.array(z.string().trim().min(1).max(1000)).max(100).default([])
}).strict().superRefine((value, ctx) => {
  if (value.integrationMode === "rejected" && value.lifecycleStatus !== "blocked") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["lifecycleStatus"], message: "Rejected capability packs must be blocked" });
  }
  if (value.lifecycleStatus === "production_eligible") {
    if (!value.sbomSha256) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["sbomSha256"], message: "Production eligibility requires an SBOM hash" });
    if (value.testEvidenceRefs.length === 0) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["testEvidenceRefs"], message: "Production eligibility requires test evidence" });
    if (value.sources.some(source => source.licenseReviewStatus !== "approved" || source.securityReviewStatus !== "approved")) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["sources"], message: "Every source must pass license and security review before production eligibility" });
    }
  }
});

export type UpstreamSourceManifest = z.infer<typeof upstreamSourceManifestSchema>;
export type CapabilityPackManifest = z.infer<typeof capabilityPackManifestSchema>;
export type SourceIntakeStatus = z.infer<typeof sourceIntakeStatusSchema>;
