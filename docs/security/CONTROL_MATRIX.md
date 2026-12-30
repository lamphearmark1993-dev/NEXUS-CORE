# NEXUS CORE Security Control Matrix

**Status:** Required-control register; implementation status is not implied.

| Area | Required control | Verification evidence |
|---|---|---|
| Identity | Validate token signature, issuer, audience, expiry, and permitted algorithms | Negative and positive token tests |
| Sessions | Revoke sessions and reject revoked credentials | Revocation integration tests |
| Authorization | Default-deny, action-level server-side policy | Role/action/resource matrix |
| Project isolation | Scope every query and mutation to authorized project | Cross-project IDOR tests |
| Approval | Bind human decision to immutable action digest and expiry | Digest-tampering and expiry tests |
| Replay | Enforce idempotency and single-use execution | Duplicate and concurrent request tests |
| Audit | Append-only application write path and integrity checkpoints | Tamper-detection tests |
| AI tools | Allowlisted tools, narrow scopes, output validation | Prompt-injection and permission tests |
| External integrations | Per-provider credentials and disconnect/revocation | Credential isolation tests |
| Secrets | Secret manager, redaction, scanning, no committed secrets | Secret scanning and log tests |
| Dependencies | Lockfiles, vulnerability review, minimal dependency surface | Dependency audit output |
| Operations | Backup/restore, incident response, monitoring, rollback | Recorded recovery exercises |
| Android | Secure platform storage and API 36 target validation | Emulator and physical-device test reports |

## Release-blocking conditions

A release must be blocked if any of the following is true:

- Authentication or authorization can be bypassed.
- Cross-project access is possible.
- A restricted action can execute without a valid human approval.
- Approval can be replayed or altered after review.
- Secrets appear in logs, repository history, or client bundles.
- Audit integrity cannot be verified.
- Backup restoration or rollback has not been exercised.
- Android 16 compatibility is claimed without repeatable test evidence.

## Exceptions

Any exception requires a documented risk owner, scope, compensating controls, expiry date, and explicit approval. No exception may silently weaken project isolation or human approval gates.


## Approval workflow implementation status

The feature branch now includes project-scoped approval proposal, listing, and decision endpoints. The server computes a canonical SHA-256 digest from the project, action type, and normalized action summary. Proposal and decision requests require idempotency keys. Summaries reject secret-like field names and are limited to 8 KB. Decisions are restricted to active project owners/admins with the OIDC claim `nexus:principal_type=human`; requesters cannot decide their own proposals. Expired requests cannot be approved. Request and decision events are appended in the same database transaction as the state change.

Approval is a recorded authorization decision only. No external action executor is implemented or implied. The identity provider must be configured to issue and protect the human-principal claim before the decision endpoint can be used. PostgreSQL integration tests and security review remain required.
