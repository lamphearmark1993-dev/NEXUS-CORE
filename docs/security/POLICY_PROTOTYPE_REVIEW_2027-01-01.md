# NEXUS CORE 3.5.7 — Security Review of Policy Prototype

**Review date:** 2027-01-01  
**Scope:** Static review of `packages/policy/index.mjs`, `tests/policy.test.mjs`, `package.json`, and the CI workflow on the NEXUS baseline branch.  
**Result:** Prototype is useful for policy exploration, but it is not production-safe. No claim of runtime security certification is made.

## Verified strengths

- Authorization checks require a subject, active project membership, and explicit action permission.
- Resource/project mismatch is denied.
- Agent identities are denied direct execution of the defined sensitive action set.
- Approval decisions require a human-kind actor and reject requester self-approval.
- Approval verification binds the decision to an action digest and expiry.
- The audit helper detects simple event mutation within a supplied in-memory chain.

## Findings requiring remediation

### Critical design limitation — identity trust is external to this module

The module accepts an arbitrary JavaScript object as `actor`. It does not verify an OIDC token, session, issuer, audience, signature, or authoritative human/agent classification. The caller could forge `kind: 'human'` unless a trusted authentication boundary supplies the actor object. The module must remain behind an authenticated server boundary.

### High — action digest canonicalization

`JSON.stringify` is not a defined canonical JSON format for security-sensitive digesting. Semantically equivalent objects can serialize differently, and unsupported values can be omitted or transformed. Adopt a reviewed canonical JSON scheme, reject unsupported values, and test nested objects, arrays, Unicode, numeric edge cases, and key ordering.

### High — shallow immutability

`Object.freeze` does not recursively freeze nested approval payloads. A caller can mutate nested payload objects after approval creation. Store a validated canonical immutable payload representation and recompute the digest from persisted data at decision and execution time.

### High — in-memory approval state is not durable or concurrency-safe

The module does not persist approval records, enforce a database uniqueness constraint on idempotency keys, or atomically transition pending approvals. Concurrent decisions and replay protection require transactional storage and unique constraints.

### High — audit chain is not immutable storage

The helper creates a hash-linked in-memory sequence but has no durable append-only write boundary, trusted timestamp, independent checkpoint, key management, or external anchoring. A privileged attacker able to rewrite the whole store could recalculate the chain. Production audit integrity needs restricted database permissions and independently protected checkpoints.

### Medium — wildcard grant semantics

The `*` permission is broad. Production policy should avoid implicit wildcard grants, define action namespaces, and require explicit privileged grants with separate review and tests.

### Medium — incomplete sensitive-action classification

The sensitive action list is illustrative and may omit future high-impact operations. Use a centralized, versioned action registry with default-deny risk classification. Unknown action types must never bypass approval policy.

### Medium — tests are narrow

Current tests do not cover forged actor context, canonicalization, deep mutation, concurrent approval decisions, persistent replay, cross-project resource IDs across all API routes, or audit-store compromise.

## Required next implementation gates

1. Implement an authenticated request context from a selected OIDC provider; do not accept client-supplied actor claims.
2. Implement database-backed project membership and action grants with transaction-safe enforcement.
3. Introduce canonical payload validation and immutable approval snapshots.
4. Persist approval state with unique idempotency constraints and atomic compare-and-set transitions.
5. Persist audit events through a restricted append path and protect checkpoints independently.
6. Add negative, concurrency, and integration tests before enabling any external action.
7. Complete an ASVS 5.0.0-based verification mapping and independent security review before production.

## Test and deployment status

The repository contains five policy test cases and a GitHub Actions workflow definition. A GitHub Actions workflow run was not returned for the policy implementation commit when checked on 2027-01-01. Therefore, CI execution and remote test results remain unverified. No deployment has been performed.
