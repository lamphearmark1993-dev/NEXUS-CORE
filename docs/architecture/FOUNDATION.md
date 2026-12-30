# NEXUS CORE Foundation Architecture

**Status:** Proposed architecture baseline; not implemented or validated.

## System boundaries

- **Client layer:** Web, desktop, and Android clients present project data and request operations. Clients are untrusted.
- **API layer:** Authenticates requests, validates inputs, applies authorization, enforces approval gates, and returns normalized responses.
- **Domain services:** Own project, task, assignment, approval, and audit business rules.
- **Persistence layer:** Stores durable domain records with tenant/project scoping and transactional constraints.
- **Integration adapters:** Connect approved AI providers and external systems through narrowly scoped interfaces.
- **Operations layer:** Handles configuration, observability, backup, recovery, and deployment controls.

## Request path

1. Client sends a request with an authenticated session and a unique request/idempotency key where required.
2. API validates schema, authentication, resource scope, and request size.
3. Authorization service evaluates the actor, project, resource, action, and policy version.
4. For gated actions, the API creates an approval request and returns a pending state; it does not execute the action.
5. An authorized human reviews the exact action summary and digest.
6. The execution service verifies approval, expiry, scope, digest, and replay protection before dispatch.
7. Outcome and relevant state transitions are recorded in the audit stream.

## Trust boundaries

- Client to API: all client input is untrusted.
- API to database: enforce parameterized queries and project-scoped access; do not rely on UI filtering.
- API to AI provider: send only approved, minimized context; treat provider output as untrusted.
- AI agent to tools: tool calls are proposals until policy and approval checks pass.
- Integration to external system: credentials are isolated; outbound actions are allowlisted and logged.

## Core invariants

- No cross-project access without an explicit, audited grant.
- No permission is inferred from a role label alone; the server evaluates action-level policy.
- No AI agent can approve its own restricted action.
- Approval binds to a specific immutable action digest and expires.
- A repeated request cannot cause duplicate execution.
- Audit events are append-only at the application level; corrections are compensating events.
- Secrets and tokens never appear in logs, prompts, repository files, or audit payloads.

## Availability and resilience

Initial deployment topology, recovery objectives, and provider selection remain TBD—verification required. Before production, define health checks, timeouts, retry budgets, circuit breakers, backup/restore tests, data retention, and incident response. Avoid automatic retries for non-idempotent external operations.

## Architecture decisions still required

- Identity provider and OIDC configuration.
- Session model and WebAuthn/passkey policy.
- Database hosting and encryption/key-management design.
- Event integrity/checkpoint strategy.
- AI provider routing and data residency controls.
- Local execution trust model and offline synchronization conflict rules.
- Deployment environment and recovery objectives.
