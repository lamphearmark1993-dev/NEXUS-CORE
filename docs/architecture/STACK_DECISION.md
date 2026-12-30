# Provisional Stack Selection

**Status:** Proposed implementation default; owner approval and CI validation pending.

| Layer | Proposed default | Rationale |
|---|---|---|
| Runtime | Node.js 22 LTS | Mature server runtime |
| Language | TypeScript strict mode | Typed contracts and maintainability |
| HTTP | Fastify 5 | Small, schema-friendly HTTP service |
| Validation | Zod | Runtime configuration and input validation |
| Identity | OIDC JWT + remote JWKS via jose | Standards-based token verification |
| Database | PostgreSQL | Relational integrity and transaction support |
| Driver | node-postgres | Direct SQL and explicit query control |
| Tests | Vitest | Unit and integration test runner |
| API contract | OpenAPI 3.1 | Language-neutral client contract |

## Constraints

- This is a provisional default, not a finalized enterprise technology decision.
- OIDC issuer, audience, JWKS endpoint, and signing algorithms must be verified with the selected identity provider.
- Database TLS and certificate policy must be configured for hosted environments.
- The initial service is a modular monolith; microservices are not assumed.
- No frontend framework, hosting vendor, or production deployment provider is selected.
- Dependency versions must be locked and reviewed before a release.
- A successful compile or health response does not establish production readiness.
