import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { FastifyReply, FastifyRequest } from "fastify";
import { config } from "./config.js";

const jwks = createRemoteJWKSet(new URL(config.oidcJwksUrl));

export interface AuthenticatedSubject {
  subjectId: string;
  claims: JWTPayload;
}

declare module "fastify" {
  interface FastifyRequest {
    authenticatedSubject: AuthenticatedSubject | null;
  }
}

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    await reply.code(401).send({ error: { code: "UNAUTHENTICATED", message: "Bearer token required" } });
    return;
  }

  const token = header.slice("Bearer ".length).trim();
  if (!token || token.length > 16_384) {
    await reply.code(401).send({ error: { code: "UNAUTHENTICATED", message: "Invalid bearer token" } });
    return;
  }

  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: config.oidcIssuerUrl,
      audience: config.oidcAudience,
      algorithms: ["RS256", "ES256"]
    });
    if (typeof payload.sub !== "string" || payload.sub.length === 0) {
      await reply.code(401).send({ error: { code: "UNAUTHENTICATED", message: "Token subject is missing" } });
      return;
    }
    request.authenticatedSubject = { subjectId: payload.sub, claims: payload };
  } catch {
    await reply.code(401).send({ error: { code: "UNAUTHENTICATED", message: "Invalid or expired bearer token" } });
  }
}
