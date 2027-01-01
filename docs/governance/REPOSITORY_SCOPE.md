# NEXUS CORE Repository Scope Boundary

**Version:** 3.5.7  
**Status:** Governance control and repository hygiene requirement.

## NEXUS scope

This repository is the source for NEXUS CORE and its supporting platform components. It may contain NEXUS architecture, application code, API contracts, schemas, tests, security documentation, and NEXUS-specific operational material.

## Excluded governance domains

THE 500 SOCIETIES is a separate project with its own identity, governance, records, permissions, ownership decisions, and source-of-truth requirements. Its society charters, research registers, contributor records, taxonomy, and project-specific operational artifacts do not belong in this repository.

Potential future shared technology or services must be implemented as separately scoped interfaces with separate authorization and data boundaries. A shared technical capability does not merge project identities or governance.

## Repository observation and containment

A review of the public `main` branch on 2027-01-01 found recent commit messages describing Society 049 and Society 050 work in this repository. This is inconsistent with the intended separation boundary.

To avoid rewriting or deleting existing history, the NEXUS CORE workstream continues on the dedicated `nexus-core-3.5.7` branch, based on the last identified NEXUS policy documentation commit `3a866d1b26721c534bd801401a692636555dfcfd`.

No unrelated files or history have been deleted, rewritten, or modified by this scope correction. The owner should review the repository's `main` branch and decide whether the unrelated project material should be moved to its proper source repository. Do not perform that migration without explicit owner approval.

## Required controls

- New commits on the NEXUS branch must be NEXUS-specific.
- CI should reject or flag known out-of-scope project directories and metadata.
- NEXUS APIs must use project-scoped identifiers and server-enforced authorization.
- Cross-project sharing requires explicit, separately auditable grants.
- Never copy private records or credentials between project domains.
