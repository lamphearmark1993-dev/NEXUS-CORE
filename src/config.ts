import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  OIDC_ISSUER_URL: z.string().url(),
  OIDC_AUDIENCE: z.string().min(1),
  OIDC_JWKS_URL: z.string().url(),
  DATABASE_URL: z.string().min(1),
  DATABASE_SSL: z.enum(["true", "false"]).default("false"),
  GEMINI_API_KEY: z.string().min(1).optional(),
  MESHY_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).optional(),
  GOOGLE_OAUTH_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().min(1).optional(),
  GOOGLE_OAUTH_REDIRECT_URI: z.string().url().optional()
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`Invalid runtime configuration:\n${issues.join("\n")}`);
}

export const config = Object.freeze({
  environment: parsed.data.NODE_ENV,
  host: parsed.data.HOST,
  port: parsed.data.PORT,
  logLevel: parsed.data.LOG_LEVEL,
  oidcIssuerUrl: parsed.data.OIDC_ISSUER_URL,
  oidcAudience: parsed.data.OIDC_AUDIENCE,
  oidcJwksUrl: parsed.data.OIDC_JWKS_URL,
  databaseUrl: parsed.data.DATABASE_URL,
  databaseSsl: parsed.data.DATABASE_SSL === "true",
  geminiApiKey: parsed.data.GEMINI_API_KEY,
  meshyApiKey: parsed.data.MESHY_API_KEY,
  geminiModel: parsed.data.GEMINI_MODEL,
  googleOAuthClientId: parsed.data.GOOGLE_OAUTH_CLIENT_ID,
  googleOAuthClientSecret: parsed.data.GOOGLE_OAUTH_CLIENT_SECRET,
  googleOAuthRedirectUri: parsed.data.GOOGLE_OAUTH_REDIRECT_URI
});
