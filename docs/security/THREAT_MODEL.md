# NEXUS CORE Initial Threat Model

**Status:** Initial design review input; not a security audit or proof of mitigation.

## Assets

- Owner identity, credentials, sessions, and recovery methods.
- Project data, private documents, business plans, and creator-owned intellectual property.
- Approval records and action digests.
- Integration credentials and provider tokens.
- Audit history, operational configuration, and backups.

## Threat actors and failure sources

- External attackers attempting account takeover or API abuse.
- Malicious or compromised project collaborators.
- Compromised client devices or browser sessions.
- Prompt injection and malicious content in files, messages, or external tool results.
- Over-privileged or misconfigured AI agents and integrations.
- Accidental operator errors, replayed requests, and software defects.
- Supply-chain compromise in dependencies or build pipelines.

## High-priority threats and required controls

| Threat | Required control |
|---|---|
| Account takeover | Strong authentication, WebAuthn support, secure recovery, session revocation, rate limits |
| Cross-project data exposure | Server-side project scoping, deny-by-default authorization, isolation tests |
| Privilege escalation | Central policy evaluation, least privilege, explicit role grants, audit |
| Prompt injection | Treat retrieved content as data, isolate instructions, tool allowlists, approval gates |
| Unauthorized external action | Human approval bound to action digest, expiry, idempotency, execution-time revalidation |
| Replay or duplicate execution | Idempotency keys, unique constraints, state-machine validation |
| Secret leakage | Secret manager, redaction, scanning, no secrets in source control |
| Audit tampering | Append-only application model, restricted write path, integrity checkpoints, independent backups |
| Dependency compromise | Lockfiles, provenance review, vulnerability scanning, minimal dependencies |
| Local device compromise | Encrypted storage, short-lived tokens, secure platform storage, remote revocation |

## Sensitive action policy

The following must be gated by explicit owner approval and policy checks: spending, payment, contract acceptance, legal commitments, IP or ownership changes, production orders, deployment, security policy changes, and external communications that create obligations. A general instruction to continue work is not approval for these actions.

## Security validation plan

- Authentication and session lifecycle tests.
- Authorization matrix tests for every role/action/resource combination.
- Cross-project isolation and IDOR tests.
- Approval digest tampering, expiry, replay, and duplicate request tests.
- Prompt-injection tests against file, email, and web content.
- Secret scanning and dependency vulnerability checks.
- Audit integrity and backup/restore tests.
- Rate-limit, abuse, and failure-mode tests.

## Open questions

Threat likelihood and impact ratings, data classification, regulatory scope, key management, retention periods, incident response owners, and recovery objectives remain TBD—verification required.
