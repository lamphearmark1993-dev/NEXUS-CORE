# Local NEXUS CORE API Setup

**Status:** Developer instructions for the initial scaffold. Not a production deployment guide.

## Requirements

- Node.js 22 or newer
- npm
- PostgreSQL 15 or newer
- An OIDC test issuer with a JWKS endpoint

## Configure

1. Copy `.env.example` to `.env`.
2. Set `OIDC_ISSUER_URL`, `OIDC_AUDIENCE`, and `OIDC_JWKS_URL` to values from a trusted development identity provider.
3. Set `DATABASE_URL` to a disposable local development database.
4. Keep `.env` out of Git. Never use production credentials in local development.

The service intentionally fails startup when required configuration is missing.

## Install and build

```bash
npm install
npm run typecheck
npm run build
npm run dev
```

## Database initialization

Apply `database/migrations/001_initial_core.sql` to a disposable development database using your PostgreSQL migration workflow. The SQL file is an initial migration candidate and requires review before any production use.

The initial API exposes:
- `GET /health/live` — process liveness
- `GET /health/ready` — database readiness
- `GET /v1/me` — authenticated token subject
- `GET /v1/projects` — active projects for the authenticated subject
- `GET /v1/projects/{projectId}/work-items` — work items in projects where the subject has active membership

Protected endpoints require a valid OIDC bearer token. A local bypass is deliberately not provided.

## Current limitations

- No project/work-item write endpoints are implemented yet.
- No approval execution engine is implemented.
- No automatic migration runner is wired into application startup.
- No production identity provider or database is configured.
- CI currently performs dependency installation, TypeScript type-checking, and compilation; it does not yet run integration tests.
