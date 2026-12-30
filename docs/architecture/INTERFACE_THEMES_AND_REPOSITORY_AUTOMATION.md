# NEXUS Interface Themes and Repository Intelligence

## Interface theme system

The theme catalogue is implemented in `src/interface/themes.ts`. It defines eight selectable visual directions using shared semantic tokens so screens remain consistent while colors and effects change.

1. **Nebula Command** — default NEXUS identity; deep space, violet, cyan and restrained star texture.
2. **Aurora Glass** — teal/green aurora, blue accents, translucent surfaces and expressive but controlled motion.
3. **Obsidian Studio** — graphite, warm metallic accents and low-distraction premium styling.
4. **Cyberpunk Neon** — magenta, electric cyan and lime accents for creative/developer sessions.
5. **Solar Flare** — warm amber, copper and deep brown for an energetic studio feel.
6. **Deep Ocean** — calm blues and teals for long work sessions.
7. **Minimal Light** — crisp bright surfaces for business, writing and daylight use.
8. **Retro Terminal** — phosphor green and grid accents for command/developer mode.

Nebula is the default. Users should be able to select a theme, preview it, restore defaults, and use a system-aware light/dark setting. Theme changes must not alter feature access or security policy. Respect reduced-motion preferences, WCAG contrast, keyboard focus, screen readers, high-contrast settings and user choice. Do not use color as the only status indicator.

### Recommended application shell

- **Home / Command Center:** universal prompt, active tasks, quick actions, project health.
- **AI Workspace:** conversation, live task plan, helper roster, approvals and artifacts.
- **Projects:** NEXUS ventures and workspaces, each with scoped context and permissions.
- **Developer Hub:** repository health, diffs, issues, CI, dependency updates and review queues.
- **Knowledge:** searchable documents, source citations, decision log and project memory.
- **Studio:** science, creative, media, games and business specialist workspaces.
- **Activity:** audit log, automation history, notifications and checkpoints.
- **Settings:** theme, models, providers, integrations, permissions, budgets and privacy.

The first implementation in this repository is a typed theme catalogue, not a finished graphical frontend. This repository currently identifies itself as a core API; the UI components and theme preview screens require a client application.

## Repository intelligence and update strategy

NEXUS should maintain a repository registry, not indiscriminately copy or rewrite every repository. Each connected repository has a provider, identity, default branch, visibility, permission scope, automation mode, last inspected commit and audit trail.

Supported provider targets in the contract:
- GitHub
- GitLab
- Bitbucket
- Azure DevOps
- local Git repositories

A provider adapter must be explicitly connected and authorized. A repository visible in a listing is not automatically authorized for write access or code execution.

### Discovery snapshot

At the time this design was implemented, the connected GitHub integration listed three repositories owned by the account:
- `lamphearmark1993-dev/NEXUS-CORE` — active NEXUS development repository; the current branch is `feature/core-foundation`.
- `lamphearmark1993-dev/mmmm` — GitHub reports the repository as empty.
- `lamphearmark1993-dev/awesome-nodejs` — listed as accessible, but the expected root `README.md` and `package.json` paths were not retrievable through the current connector call; inspect its actual tree/default branch before proposing changes.

This is a connector-visible snapshot, not a claim that every GitHub organization, private repository, or other Git provider has been connected.

### Continuous repository pipeline

1. Discover repositories and record provider identity and permissions.
2. Inventory default branch, manifests, lockfiles, CI workflows, license, security policy and project purpose.
3. Monitor pushes, pull requests, releases, security advisories and dependency changes using webhooks where available; use scheduled polling as a fallback.
4. Classify changes: security patch, dependency patch/minor/major, upstream feature, code quality, documentation, breaking API, or migration.
5. Evaluate release notes, changelogs, license, provenance, compatibility and supply-chain risk.
6. Create an isolated update branch and prepare a focused pull request.
7. Run format, lint, typecheck, unit, integration, build, security and compatibility checks appropriate to the repository.
8. Attach evidence, dependency diff, SBOM/provenance where supported, test results and rollback notes.
9. Request human review for high-risk changes; never auto-merge or deploy by default.
10. Record outcome and continue monitoring.

### Automation levels

- `observe_only`: inventory and report only. Default for every newly discovered repository.
- `security_updates`: prepare low-risk security patch updates for review.
- `dependency_pull_requests`: prepare low-risk dependency patch/minor PRs after checks.
- `reviewed_code_updates`: prepare narrowly scoped code-quality or documented upstream changes for review; never merge automatically.

Major dependency changes, high/critical risk, license changes, migrations, security-sensitive code, ownership/IP changes, and production releases always pause for explicit review.

### Update policy

The repository registration and candidate schemas are in `src/repositories/contracts.ts`. They define allowed providers, automation levels, operations, run states and a conservative policy function. Unit tests cover safe defaults and rejection of high-risk/major updates.

A Dependabot configuration is added for this NEXUS-CORE repository to propose weekly npm and GitHub Actions dependency updates. It creates reviewable pull requests; it does not grant NEXUS permission to modify other repositories. It does not auto-merge or deploy.

### Credentials and account-wide monitoring

The current GitHub connector can list repositories visible to the connected account in this ChatGPT session. That does not give the NEXUS runtime an always-on GitHub token. To monitor and update all repositories continuously, the deployed NEXUS service needs an explicitly installed GitHub App (preferred) with least-privilege repository permissions, or another approved provider connection. Store installation tokens in a secrets vault, rotate them, log each action, and allow users to revoke access.

Do not use broad personal access tokens where a scoped GitHub App installation token is sufficient. Do not execute code from an upstream repository until it has passed license, dependency, provenance, sandbox and security review.

## Implementation status

Implemented:
- eight typed theme palettes and visual effect presets;
- default theme and safe fallback;
- repository registration, update candidate and sync-run contracts;
- conservative policy function that blocks major and high-risk automatic update preparation;
- tests for themes and repository automation defaults;
- Dependabot schedule for this repository's npm and GitHub Actions dependencies.

Not yet implemented:
- actual theme-aware frontend, theme picker and live previews;
- repository registry persistence and provider adapters;
- GitHub App installation and secret storage in NEXUS runtime;
- webhooks/scheduled cross-repository polling service;
- isolated update branches, automated PR creation, SBOM and security scanning;
- user-facing repository dashboard and approval queue.

No automatic repository writes, merges or deployments are enabled by this design.
