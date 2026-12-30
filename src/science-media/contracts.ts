import { z } from "zod";

const safeId = z.string().trim().min(3).max(160);
const httpUrl = z.string().url().refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" || url.protocol === "http:";
}, "Only HTTP(S) source URLs are accepted");

export const scienceProjectSchema = z.object({
  projectId: safeId,
  title: z.string().trim().min(1).max(160),
  domain: z.enum(["astronomy","astrophysics","heliophysics","planetary_science","orbital_mechanics","earth_observation","radio_astronomy","space_visualization","other"]),
  objective: z.string().trim().min(1).max(5000),
  dataSources: z.array(httpUrl).max(30).default([]),
  environmentProfile: z.enum(["python_science_cpu","python_science_gpu","jupyter_sandbox"]).default("python_science_cpu"),
  externalNetwork: z.boolean().default(false),
  requiresHumanApproval: z.literal(true).default(true)
}).strict();

export const scienceJobSchema = z.object({
  projectId: safeId,
  jobType: z.enum(["notebook","simulation","data_analysis","visualization","image_processing","report"]),
  sourceRevision: z.string().trim().min(7).max(80).optional(),
  inputArtifactIds: z.array(safeId).max(100).default([]),
  resourceClass: z.enum(["small_cpu","large_cpu","gpu"]).default("small_cpu"),
  timeoutSeconds: z.number().int().min(10).max(86400).default(1800),
  networkPolicy: z.enum(["disabled","approved_data_sources_only"]).default("disabled"),
  publishArtifact: z.literal(false).default(false)
}).strict();

export const mediaSourceSchema = z.object({
  sourceId: safeId,
  name: z.string().trim().min(1).max(180),
  sourceType: z.enum(["official_broadcaster","licensed_fast","user_playlist","free_to_air_tuner","radio_directory","public_archive","film_archive","official_streaming_app"]),
  homepage: httpUrl.optional(),
  catalogUrl: httpUrl.optional(),
  rightsStatus: z.enum(["provider_authorized","public_domain_item_verified","open_license_item_verified","user_authorized_source","rights_unverified"]),
  territory: z.array(z.string().trim().length(2).toUpperCase()).max(100).default([]),
  attributionRequired: z.boolean().default(false),
  redistributionAllowed: z.boolean().default(false),
  enabled: z.boolean().default(false)
}).strict().superRefine((value, ctx) => {
  if (value.rightsStatus === "rights_unverified" && value.enabled) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["enabled"], message: "Rights-unverified sources cannot be enabled for playback catalog recommendations" });
  }
  if (value.redistributionAllowed && !["public_domain_item_verified","open_license_item_verified"].includes(value.rightsStatus)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["redistributionAllowed"], message: "Redistribution requires item-level public-domain or open-license evidence" });
  }
});

export const filmRecordSchema = z.object({
  filmId: safeId,
  title: z.string().trim().min(1).max(240),
  releaseYear: z.number().int().min(1888).max(2200).optional(),
  runtimeMinutes: z.number().int().min(1).max(1000).optional(),
  genres: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  viewingUrl: httpUrl,
  providerName: z.string().trim().min(1).max(180),
  rightsStatus: z.enum(["public_domain_verified","open_license_verified","provider_licensed","rights_unverified"]),
  rightsEvidenceUrl: httpUrl.optional(),
  territory: z.array(z.string().trim().length(2).toUpperCase()).max(100).default([]),
  aiSummary: z.string().trim().max(3000).optional(),
  humanApproved: z.boolean().default(false)
}).strict().superRefine((value, ctx) => {
  if (["public_domain_verified","open_license_verified"].includes(value.rightsStatus) && !value.rightsEvidenceUrl) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["rightsEvidenceUrl"], message: "Item-level rights evidence is required" });
  }
});

export const playbackRequestSchema = z.object({
  sourceId: safeId,
  mediaId: safeId.optional(),
  playbackType: z.enum(["live_tv","radio","film","user_media"]),
  fullscreen: z.boolean().default(true),
  targetDeviceId: safeId.optional(),
  userConfirmed: z.literal(true),
  externalProviderHandoff: z.boolean().default(false)
}).strict();

export const mediaSearchSchema = z.object({
  query: z.string().trim().min(1).max(300),
  category: z.enum(["live_tv","radio","public_domain_films","open_license_films","licensed_free_movies","science_media","all"]).default("all"),
  releaseYearBefore: z.number().int().min(1888).max(2200).optional(),
  includeRightsUnverified: z.literal(false).default(false),
  limit: z.number().int().min(1).max(50).default(20)
}).strict();

export type ScienceProject = z.infer<typeof scienceProjectSchema>;
export type ScienceJob = z.infer<typeof scienceJobSchema>;
export type MediaSource = z.infer<typeof mediaSourceSchema>;
export type FilmRecord = z.infer<typeof filmRecordSchema>;
