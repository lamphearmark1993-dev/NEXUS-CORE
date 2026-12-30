# NEXUS CORE Foundation Acceptance Criteria

**Status:** Test requirements; not evidence that tests have run or passed.

## Identity and sessions

- Unauthenticated requests to protected endpoints are rejected.
- Revoked sessions cannot access protected resources.
- Authentication recovery cannot silently grant elevated project permissions.
- Session and credential material is never written to logs.

## Project authorization

- A member can access only projects for which they have an active grant.
- A user cannot read or mutate another project's resources by changing an identifier.
- Revoked and invited memberships do not grant active access.
- Every sensitive action is checked server-side, not only in the client.

## Approval workflow

- A restricted action creates a pending approval and is not executed at submission time.
- Approval binds to an immutable action digest and project scope.
- Any change to the action payload invalidates the approval.
- Expired, rejected, or already-consumed approvals cannot execute.
- Duplicate idempotency keys do not cause duplicate execution.
- The requester/AI agent cannot approve its own restricted action where policy prohibits it.
- The approval record identifies the human decision-maker and timestamp.

## Audit

- State-changing operations emit correlated audit events.
- Audit events cannot be edited or deleted by ordinary application roles.
- Audit records omit secrets and unnecessary sensitive payload data.
- Integrity verification detects altered or missing event links/checkpoints.

## AI and integrations

- Retrieved files, emails, and external responses are treated as untrusted data.
- Tool execution is constrained by explicit allowlists and project scope.
- AI output cannot bypass authorization or approval enforcement.
- Disconnected integrations are clearly represented as disconnected.

## Android 16 target

- Build and install tests run on an Android 16 / API 36 emulator and supported physical device.
- Authentication, secure storage, network error handling, and session revocation are tested.
- Compatibility is not declared until evidence from the above tests is recorded.

## Release gate

No production release until security tests, operational monitoring, backup/restore, incident response, deployment rollback, and owner approval are documented and verified.
