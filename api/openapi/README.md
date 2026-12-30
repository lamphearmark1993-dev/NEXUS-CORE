# API Contract Baseline

**Status:** Contract planning only. No running API is implied.

The first versioned API should expose narrowly scoped resources under `/v1`:

- `GET /v1/me` — authenticated subject and session context.
- `GET /v1/projects` — projects the caller is authorized to discover.
- `GET /v1/projects/{projectId}/work-items` — project-scoped work items.
- `POST /v1/projects/{projectId}/work-items` — create a work item.
- `POST /v1/projects/{projectId}/approvals` — submit a proposed gated action.
- `GET /v1/projects/{projectId}/approvals` — list approvals visible to caller.
- `POST /v1/projects/{projectId}/approvals/{approvalId}/decision` — approve or reject, subject to owner/role policy.
- `GET /v1/projects/{projectId}/audit-events` — authorized audit read.

## Contract requirements

- Require authenticated identity for all non-public routes.
- Validate path, query, and body schemas; reject unknown sensitive fields.
- Enforce project membership and action-level authorization on the server.
- Return consistent error envelopes with stable machine-readable codes.
- Use pagination cursors and bounded page sizes.
- Require idempotency keys for state-changing requests that may be retried.
- Never expose credentials, internal stack traces, or other projects' existence through errors.
- Approval decision requests must bind to the stored action digest; clients cannot replace the approved payload.
- Apply rate limits and request-size limits.

## Error codes (initial proposal)

`UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `CONFLICT`, `APPROVAL_REQUIRED`, `APPROVAL_EXPIRED`, `IDEMPOTENCY_CONFLICT`, `RATE_LIMITED`, `INTERNAL_ERROR`.

Detailed schemas, authentication flows, pagination shape, and response examples must be captured in a formal OpenAPI document before implementation.
