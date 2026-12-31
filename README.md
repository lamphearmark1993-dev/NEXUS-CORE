# NEXUS CORE

NEXUS CORE is the coordination and governance foundation for the NEXUS platform. It is intended to support project-scoped identity, permissions, durable work records, human approval workflows, auditable events, and controlled integrations across web, desktop, and mobile clients.

> **Project status:** Architecture and implementation foundation. This repository does not yet represent a deployed or production-ready application. Features described below are requirements and planned components unless implementation and tests are explicitly documented.

## Product principles

1. **Human authority:** The owner retains final authority over financial, legal, intellectual-property, security, production, deployment, and external commitments.
2. **Default deny:** Access is denied unless a server-side policy explicitly permits the requested operation.
3. **Project isolation:** Each project has its own context, access boundaries, records, and approval scope.
4. **Auditable execution:** Sensitive actions must have traceable requests, approvals, outcomes, and actor identities.
5. **Explicit integration state:** Planned integrations must not be represented as connected or synchronized until verified.
6. **Least privilege:** Users, services, and AI agents receive only the minimum permissions required.
7. **Evidence-based status:** A design requirement is not a completed feature; a passing structural check is not proof of runtime security.

## Target platform

- Web application and API
- Desktop client
- Android companion application; Android 16 / API 36 is a required compatibility target, not yet verified by device or runtime testing
- Hybrid cloud and local execution model
- Multiple AI providers and tools behind controlled, project-scoped interfaces

## Initial architecture workstreams

| Workstream | Intended responsibility | Status |
|---|---|---|
| Identity and authentication | OIDC integration, WebAuthn/passkey support, session lifecycle | Planned |
| Authorization | Server-enforced project-scoped roles and permissions | Planned |
| Work records | Durable projects, tasks, assignments, and state transitions | Planned |
| Approval queue | Human approval for gated actions, expiry, idempotency | Planned |
| Audit history | Append-only event records and verifiable checkpoints | Planned |
| API foundation | Versioned contracts, validation, error model | Planned |
| Owner dashboard | Visibility into work, approvals, and system state | Planned |
| AI role separation | Executive, Moderator, and Secretary responsibilities with explicit boundaries | Planned |
| Test and security validation | Unit, integration, authorization, and threat-based tests | Planned |

## Governance and approval gates

The system must not allow an AI agent to self-approve a restricted action. The following actions require explicit human authorization and appropriate evidence: spending or financial commitments, contracts and legal commitments, ownership or IP changes, external communications that create commitments, production orders, security-sensitive changes, and deployment to production.

Approval records should bind the approving identity to a specific action digest, project, scope, and expiry. Replays must be rejected through idempotency controls. Approval must not be inferred from silence or from a general instruction to continue development.

## Suggested repository structure

```text
/
├── README.md
├── docs/
│   ├── architecture/
│   ├── security/
│   ├── governance/
│   └── decisions/
├── api/
│   └── openapi/
├── database/
│   └── migrations/
├── apps/
│   ├── web/
│   ├── desktop/
│   └── android/
├── services/
├── packages/
└── tests/
    ├── unit/
    ├── integration/
    └── security/
```

Directories will be added with their first substantive files; empty directories are not tracked by Git.

## Implementation sequence

1. Define identity, authentication, and session requirements.
2. Define project-scoped authorization and enforce default-deny server-side checks.
3. Define durable project, task, and assignment records.
4. Define human approval workflows for restricted actions.
5. Define append-only audit events and integrity verification.
6. Implement the owner-facing status and approval experience.
7. Add separated AI roles and controlled tool execution.
8. Validate security boundaries and integration behavior with automated tests.
9. Validate Android 16 compatibility on supported devices/emulators before claiming support.

## Definition of done

A component is not marked complete solely because a specification exists or a file has been committed. Completion requires implementation evidence, relevant automated tests, documented limitations, and review of security-sensitive behavior. Production readiness additionally requires deployment, operational monitoring, recovery procedures, and owner approval.

## Ownership and external dependencies

Project ownership, creator-owned intellectual property, funding, partner rights, and commercial terms are governed separately and are not granted by repository access. External services, cloud providers, AI providers, and connected accounts must be explicitly configured and verified. No integration or synchronization is assumed from this repository's existence.

## Change discipline

- Use focused commits with descriptive messages.
- Document material architecture decisions in `docs/decisions/`.
- Never commit credentials, API keys, private customer data, or production secrets.
- Keep generated artifacts and local environment files out of version control.
- Require review and tests for authorization, approval, audit, and deployment changes.

## Version 3.5.6 — policy prototype

The repository now includes an executable, dependency-free Node.js policy prototype:

- `packages/policy/index.mjs`: project-scoped permission evaluation, sensitive-action classification, approval digest binding, human decision checks, and an audit hash-chain helper.
- `tests/policy.test.mjs`: tests for default-deny behavior, project-scope mismatch, agent restrictions, approval integrity/expiry, and audit tamper detection.
- `package.json`: test command using Node's built-in test runner.
- `.github/workflows/ci.yml`: CI workflow targeting Node.js 26.

**Local test evidence:** 5 tests passed on Node.js 22.16.0 on 2026-12-31. This is not a Node 26 CI result. The policy module is a pure in-process prototype: it does not authenticate users, persist records, expose an HTTP API, or provide tamper-proof storage. It must not be used as the sole production security boundary. See ADR-0001 for the runtime and security baseline.
