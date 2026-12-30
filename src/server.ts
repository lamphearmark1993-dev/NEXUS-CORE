import Fastify from "fastify";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { config } from "./config.js";
import { authenticate } from "./auth.js";
import { checkDatabase, pool } from "./db.js";

export function buildServer() {
  const app = Fastify({
    logger: { level: config.logLevel, redact: ["req.headers.authorization", "req.headers.cookie"] },
    bodyLimit: 1_048_576,
    requestTimeout: 15_000
  });

  app.decorateRequest("authenticatedSubject", null);
  app.register(helmet);
  app.register(rateLimit, { max: 100, timeWindow: "1 minute" });

  app.get("/health/live", async () => ({ status: "ok" }));

  app.get("/health/ready", async (_request, reply) => {
    const databaseReady = await checkDatabase();
    if (!databaseReady) {
      return reply.code(503).send({ status: "not_ready", dependencies: { database: "unavailable" } });
    }
    return { status: "ready", dependencies: { database: "available" } };
  });

  app.get("/v1/me", { preHandler: authenticate }, async (request) => ({
    subjectId: request.authenticatedSubject!.subjectId
  }));

  app.get("/v1/projects", { preHandler: authenticate }, async (request) => {
    const subjectId = request.authenticatedSubject!.subjectId;
    const result = await pool.query(
      `SELECT p.id, p.slug, p.name, p.status
       FROM projects p
       INNER JOIN project_memberships pm ON pm.project_id = p.id
       WHERE pm.subject_id = $1 AND pm.status = 'active' AND p.status = 'active'
       ORDER BY p.name ASC
       LIMIT 100`,
      [subjectId]
    );
    return { items: result.rows };
  });

  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: { name: error.name, code: (error as { code?: string }).code } }, "Request failed");
    if (reply.sent) return;
    const status = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    return reply.code(status).send({
      error: {
        code: status === 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR",
        message: status === 500 ? "An unexpected error occurred" : "Request could not be processed"
      }
    });
  });

  return app;
}

const app = buildServer();

async function shutdown(signal: string) {
  app.log.info({ signal }, "Shutting down NEXUS CORE API");
  try {
    await app.close();
    await pool.end();
    process.exit(0);
  } catch {
    process.exit(1);
  }
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error({ err: error }, "Failed to start NEXUS CORE API");
  process.exit(1);
}
