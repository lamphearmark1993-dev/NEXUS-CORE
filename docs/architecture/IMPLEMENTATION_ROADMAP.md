# NEXUS CORE Implementation Roadmap

**Status:** Proposed execution plan. Dates, stack selections, and completion claims require validation.

## Phase 0 — Repository and engineering controls

- Preserve architecture, threat model, API scope, schema draft, and acceptance criteria.
- Use focused feature branches and pull requests.
- Add CI checks, dependency review, secret scanning, and documented release gates.
- Keep this public repository free of credentials, private user data, and confidential commercial material.

**Exit evidence:** CI run linked to a commit; repository security controls reviewed; branch workflow documented.

## Phase 1 — Contract and stack decisions

- Select server language/framework and package manager.
- Select PostgreSQL migration and query strategy.
- Define OIDC issuer, audience, token validation, session revocation, and local development identity strategy.
- Publish OpenAPI 3.1 contract and shared error envelope.
- Define request correlation and idempotency semantics.

**Exit evidence:** Approved ADRs, reproducible local setup, API contract linting.

## Phase 2 — Secure API skeleton

- Implement health/readiness endpoints with no sensitive data.
- Implement configuration validation and structured redacted logging.
- Add request IDs, bounded payloads, rate-limit hooks, and centralized error handling.
- Fail closed if required security configuration is absent.
- Do not add a development bypass to protected routes.

**Exit evidence:** Unit tests, startup-failure tests, and API contract tests.

## Phase 3 — Identity and authorization

- Integrate the selected OIDC provider.
- Validate issuer, audience, signature, expiry, and allowed algorithms.
- Implement project-scoped authorization and membership lifecycle.
- Add cross-project isolation tests.
- Add session revocation and least-privilege policy evaluation.

**Exit evidence:** Authentication integration tests and complete authorization matrix tests.

## Phase 4 — Durable domain records

- Implement projects, memberships, work items, and transactional state transitions.
- Add database migrations, constraints, indexes, and backup/restore procedures.
- Enforce project scope in server-side queries and, where appropriate, database row-level security.

**Exit evidence:** Migration tests, concurrency tests, and isolation tests.

## Phase 5 — Approval and audit

- Store immutable action payloads and canonical digests.
- Enforce approval expiry, actor separation, replay protection, and idempotency.
- Record correlated audit events with integrity verification.
- Ensure approval and execution transitions are transactionally safe.

**Exit evidence:** Tamper, expiry, replay, duplicate-request, and audit-integrity tests.

## Phase 6 — AI and external integrations

- Add provider-neutral adapters with explicit project and data scopes.
- Treat external content and model output as untrusted input.
- Use tool allowlists, output validation, human approval gates, and per-integration disconnect controls.
- Do not claim an integration is connected until credentials and a live health check are verified.

**Exit evidence:** Prompt-injection tests, scope tests, and provider failure tests.

## Phase 7 — Quantum and virtual compute

- Implement a bounded state-vector quantum simulator with explicit qubit, gate, shot, and operation limits.
- Generate workspace-scoped virtual compute manifests without implicit cloud provisioning.
- Add simulation correctness tests and resource isolation before production worker deployment.

**Exit evidence:** Bell-state and gate tests, 20-qubit resource-limit tests, workspace authorization tests, and explicit provider provisioning approval gates.

## Phase 8 — Clients and platform validation

- Build web and desktop clients against the versioned API.
- Build Android client with Android 16 / API 36 as the target.
- Test secure storage, session revocation, network failures, and upgrade behavior on emulator and physical hardware.

**Exit evidence:** Reproducible build artifacts and recorded device test results.

## Phase 9 — Production readiness

- Complete threat-model review, penetration testing, monitoring, incident response, recovery objectives, backup/restore, deployment rollback, and owner approval.
- Keep production deployment separate from development commits.

**Exit evidence:** Signed release checklist and explicit owner authorization.
