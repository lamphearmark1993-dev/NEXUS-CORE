import { z } from "zod";

const onionHostPattern = /^[a-z2-7]{56}\.onion$/;

export const onionWebsiteInputSchema = z.object({
  url: z.string().url().max(2048).refine((value) => {
    try {
      const parsed = new URL(value);
      return ["http:", "https:"].includes(parsed.protocol)
        && onionHostPattern.test(parsed.hostname)
        && !parsed.username && !parsed.password
        && (!parsed.port || parsed.port === "80" || parsed.port === "443");
    } catch {
      return false;
    }
  }, "Only valid v3 .onion website URLs over HTTP(S) are accepted; credentials and nonstandard ports are prohibited"),
  title: z.string().trim().min(1).max(160),
  summary: z.string().trim().min(1).max(1200),
  category: z.enum(["documentation", "privacy", "journalism", "research", "human_rights", "community", "software", "other"]),
  language: z.string().trim().min(2).max(32).default("und"),
  discoveryMethod: z.enum(["user_submitted", "trusted_directory", "public_reference"]).default("user_submitted"),
  sourceReference: z.string().url().max(2048).optional()
}).strict();

export const onionWebsiteReviewSchema = z.object({
  status: z.enum(["approved", "rejected", "needs_review"]),
  reviewNote: z.string().trim().min(1).max(1000)
}).strict();

export const onionSearchQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.enum(["documentation", "privacy", "journalism", "research", "human_rights", "community", "software", "other"]).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20)
}).strict();

export type OnionWebsiteInput = z.infer<typeof onionWebsiteInputSchema>;
