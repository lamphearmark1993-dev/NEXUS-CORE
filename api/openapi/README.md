# API Contract Baseline

**Status:** Contract defined in `nexus-v1.yaml`; still no running API. Structure is checked by `scripts/validate_openapi.py` in CI, which proves the document parses and is internally consistent — not that any service implements it.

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

## The contract document

`nexus-v1.yaml` is the formal OpenAPI 3.1 document this README previously asked for. It covers every route listed above plus a project integration-state read, and encodes:

- a single `ErrorEnvelope` used by every error response, with the stable codes listed in this document
- `Idempotency-Key` as a required header on work item creation, approval submission, and approval decisions
- cursor pagination with a bounded `limit` (1–100)
- digest binding on approval decisions: the client must echo the digest issued at submission, so a substituted payload is rejected
- integration state reported as `connected`, `disconnected`, or `unavailable`, with an `evidence` field that is null when unverified

Validation notes: the checker resolves every internal `$ref`, requires an operation id and responses on each operation, and refuses external references. Passing it is structural evidence only. Implementation, runtime behavior, and security testing remain outstanding.
