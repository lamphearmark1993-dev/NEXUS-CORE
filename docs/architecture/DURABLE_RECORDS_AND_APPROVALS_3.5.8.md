# NEXUS CORE 3.5.8 — Durable Records and Approval Transaction Contract

**Status:** Implementation-ready design contract. Not a deployed database migration or running API.

## 1. Workforce directory

Workforce records represent humans and software agents, but never collapse their identity types.

### Required fields

- `id`: internal UUID.
- `project_id`: owning project UUID.
- `identity_id`: reference to a server-managed identity; nullable only for an unlinked invitation.
- `display_name`: project-visible display name.
- `worker_type`: `human` or `agent`.
- `status`: `invited`, `active`, `suspended`, `revoked`.
- `created_by`, `created_at`, `updated_at`.
- `metadata`: validated, non-authoritative profile fields.

Authorization must use identity and membership records, not profile metadata. Agent records cannot be converted to human identities by editing a row. Type changes require a separate audited administrative process and owner approval.

## 2. Task tracking

A task belongs to exactly one project. Required fields:

- `id`, `project_id`, `title`, `description`.
- `status`: `queued`, `in_progress`, `blocked`, `completed`, `cancelled`.
- `priority`: bounded enumerated value.
- `assigned_worker_id`, `created_by`, `updated_by`.
- `due_at` (optional), `created_at`, `updated_at`, `version`.

Every state transition must be validated server-side and emit an audit event in the same database transaction. Optimistic concurrency uses `version`; stale writes return conflict rather than silently overwriting newer work. Completion is not an achievement until evidence is independently recorded and verified.

## 3. Approval lifecycle

Allowed states:

`pending → approved | rejected | expired`

`approved → executing → executed | failed`

Execution may enter `executing` only through a single transaction that verifies:
- current approval state is approved;
- current time is before expiry;
- approver is still an active owner/authorized human;
- action digest matches the immutable stored payload;
- project scope and policy version still match;
- idempotency key has not been consumed.

Use a row lock or compare-and-swap update to ensure only one executor claims an approval. External calls must use an outbox pattern: commit the execution intent and outbox event atomically, then dispatch with a stable idempotency key. Record provider response and final outcome. Never hold a database transaction open while waiting on an external network call.

A change to the action after approval creates a new approval request and digest. Never edit the approved action in place.

## 4. Audit event model

Audit events should include:
- event UUID and project UUID;
- actor identity and actor type resolved from server records;
- event type and resource identity;
- correlation/request ID;
- policy version and authorization outcome;
- minimal redacted event payload;
- previous digest and current digest;
- trusted server timestamp.

Application roles must not update or delete audit rows. Use a dedicated append-only database role or stored procedure. Periodically export signed checkpoints to a separately controlled storage boundary. A hash chain alone does not prevent a privileged database administrator from rewriting the entire chain; independent checkpoints and restricted administration are required for stronger tamper evidence.

## 5. Transaction and isolation rules

- Every query is project-scoped and authorization is checked before resource access.
- Add composite foreign keys where practical so child rows cannot reference a different project.
- Use database constraints for enumerated states, uniqueness, and idempotency.
- Use transactions for task transition + audit event, approval decision + audit event, and execution claim + outbox + audit event.
- Use serializable isolation only where justified; otherwise use row locks and explicit unique constraints.
- Use parameterized queries and bounded pagination.
- Add row-level security only as defense in depth; do not assume RLS replaces application authorization.
- Migration scripts must be additive and reversible where possible. Never rewrite existing source data without an approved migration and backup.

## 6. API surface to implement

- `GET /v1/projects/{projectId}/workforce`
- `POST /v1/projects/{projectId}/workforce/invitations`
- `PATCH /v1/projects/{projectId}/workforce/{workerId}`
- `GET /v1/projects/{projectId}/tasks`
- `POST /v1/projects/{projectId}/tasks`
- `PATCH /v1/projects/{projectId}/tasks/{taskId}`
- `POST /v1/projects/{projectId}/approvals`
- `POST /v1/projects/{projectId}/approvals/{approvalId}/decision`
- `POST /v1/projects/{projectId}/approvals/{approvalId}/execute`
- `GET /v1/projects/{projectId}/audit-events`

Every mutation requires authenticated identity, server-side project/action authorization, input validation, request correlation, and audit behavior. Sensitive execution routes additionally require a valid human approval and replay protection.

## 7. Acceptance tests required before implementation is called complete

1. Cross-project foreign-key and API access attempts fail.
2. Suspended/revoked workforce members cannot be assigned or act.
3. Agent identity cannot be promoted through API fields or metadata.
4. Concurrent task updates reject stale versions.
5. Task state change and audit insertion are atomic.
6. Concurrent approval execution yields exactly one claim.
7. Expired, rejected, altered, or replayed approvals cannot execute.
8. Outbox retry does not duplicate external action when provider supports idempotency.
9. Audit rows cannot be updated/deleted by application role.
10. Checkpoint verification detects tampering and missing event ranges.
11. Logs and audit payloads redact credentials and sensitive personal data.

## 8. Release gate

No workforce, task, approval, or audit service is considered implemented until its migration, API handlers, authorization tests, transaction tests, and runtime test evidence are committed and passing in CI. No production database, provider, or external action is configured by this document.
