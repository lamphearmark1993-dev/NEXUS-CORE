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
| Identity and authentication | OIDC JWT verification scaffold; identity provider and session lifecycle unconfigured | Partial implementation |
| Authorization | Project membership checks and basic role enforcement on work-item creation | Partial implementation |
| Work records | PostgreSQL schema plus project/work-item read/create endpoints and atomic work-item creation audit | Initial implementation; DB tests pending |
| Approval queue | Project-scoped proposal/list/decision endpoints, server-computed action digests, expiry, idempotency, human-principal owner/admin decisions, and atomic audit events | Initial implementation; identity claim and PostgreSQL integration tests pending |
| Audit history | Hash-chained event writer, append-only triggers, project audit reads, and chain verification | Initial implementation; DB tests pending |
| API foundation | Fastify API, health checks, config validation, rate limits, OpenAPI draft | Initial implementation; CI pending |
| AI provider adapters | Provider-neutral contract and Gemini SDK adapter; key not configured | Adapter implemented; not connected |
| Google Workspace | Drive, Docs, and Sheets read adapters with per-file OAuth scope; no user authorization | Adapters scaffolded; not connected |
| Owner dashboard | Visibility into work, approvals, and system state | Planned |
| Android client | Android 16 / API 36 target | Planned; not device-tested |
| Test and security validation | Gemini adapter input tests and CI typecheck/build/test workflow | Initial tests; CI result pending |
| Quantum and virtual compute | Bounded 20-qubit classical simulator and project-scoped VM configuration manifests | Initial implementation; CI/runtime evidence pending |
| 3D and game creation | AI 3D asset generation, Blender processing, Unity/Unreal editor automation, game generation, and QA | Architecture specified; implementation planned |

## Current implementation snapshot

The `feature/core-foundation` branch contains the first Fastify/TypeScript API, OIDC JWT verification, PostgreSQL connection pool, initial relational migration, project and work-item endpoints, idempotent work-item creation, Gemini provider adapter, Google Drive/Docs/Sheets OAuth/client adapters, and an authenticated integration-status endpoint. These are source-code implementations, not evidence of a deployed service or a completed Google connection. See `docs/integrations/GOOGLE_WORKSPACE_STATUS.md` for the verified account findings and remaining setup.

## Governance and approval gates

The system must not allow an AI agent to self-approve a restricted action. The approval decision endpoint also requires the configured OIDC claim `nexus:principal_type=human`; the identity provider must issue this claim for human users before the endpoint can be used. The following actions require explicit human authorization and appropriate evidence: spending or financial commitments, contracts and legal commitments, ownership or IP changes, external communications that create commitments, production orders, security-sensitive changes, and deployment to production.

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
10. Implement the 3D and game creation architecture in phased, testable increments.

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

## Quantum & Virtual Compute Mode

The feature branch includes a bounded classical state-vector quantum circuit simulator supporting up to 20 logical qubits, common single-qubit gates, CNOT/CZ/SWAP, and sampled measurements. Workspace owners and members can generate virtual compute configuration manifests with starter, standard, compute, quantum-lab, or bounded custom profiles. A manifest is not a provisioned VM or physical quantum computer. No cloud resource is created and no provider billing is initiated. See [Quantum & Virtual Compute Mode](docs/architecture/QUANTUM_AND_VIRTUAL_COMPUTE.md).

## AI 3D & Game Creation Studio

The architecture specification defines natural-language-to-3D and game workflows across 3D asset generation, procedural worlds, characters and animation, Blender, Unity, Unreal Engine, complete game scaffolding, and automated QA. It proposes provider-neutral integrations with Tripo, Meshy, and Hyper3D Rodin, plus version-aware Unity CLI and Unreal MCP/Python adapters. These are candidate integrations and planned capabilities; no external provider, editor, GPU worker, or engine adapter is represented as connected or complete. See [AI 3D & Game Creation Studio](docs/architecture/AI_3D_GAME_CREATION_STUDIO.md).

### Initial Creative Studio implementation

The feature branch now includes a project-scoped creative brief contract, brief creation/list endpoints, an idempotent creative job queue record API, job listing/detail endpoints, and migrations `003_creative_studio.sql` and `004_creative_worker_leases.sql` for briefs, jobs, assets, provider and engine connection status, artifacts, QA run metadata, and worker leases. Zod contracts and unit tests cover brief/job validation and bounds. These endpoints store and audit job requests; a server-side Meshy API v2 client is now implemented with bounded text-to-3D requests, task polling, response validation, and sanitized errors. The client is not yet invoked by a worker. No API key was supplied to this repository change; deployment secrets have not been inspected, and no live provider connection is verified. Initial internal worker-queue primitives now support concurrent claim with PostgreSQL SKIP LOCKED, leases, heartbeats, state transitions, bounded retries, lease recovery, and audit events. They are not yet wired to a continuously running worker process or provider executor. Asset downloads, Blender processing, Unity/Unreal adapters, and game builds remain outstanding. Database migration execution and CI results remain unverified.


## 2D, Retro Console & Game Recreation Studio

The Creative Studio scope now includes 2D games and an extensible engine registry, alongside 3D, Unity, and Unreal workflows. The dedicated architecture covers Godot, Unity 2D, Defold, GameMaker, Unreal Paper 2D, and custom frameworks as adapter candidates; SNES homebrew using PVSnesLib; N64 homebrew using libdragon; and rights-aware original games, authorized remakes/ports, and clean-room compatibility projects. See [2D, Retro Console & Game Recreation Studio](docs/architecture/2D_RETRO_CONSOLE_GAME_STUDIO.md) and the [implementation roadmap](docs/architecture/IMPLEMENTATION_ROADMAP.md).

**Status:** Architecture and roadmap added only. No 2D engine adapter, SNES/N64 toolchain, emulator test, ROM build, physical-console test, or game recreation pipeline is yet implemented or verified. A console compatibility claim requires a successful build and the relevant emulator or hardware test evidence.


## Universal Console Platform

NEXUS is being designed for broad game-console and handheld coverage across Nintendo, PlayStation, Xbox, Sega, Atari, and other legacy systems, plus modern PC handhelds. A universal adapter registry will track each target's exact hardware, SDK/toolchain, access authorization, asset formats, build and emulator results, devkit/retail hardware evidence, and certification state. Open homebrew toolchains and closed commercial-console SDKs follow separate lawful workflows. See [Universal Console Platform](docs/architecture/UNIVERSAL_CONSOLE_PLATFORM.md).

**Status:** Architecture and roadmap only. No universal console adapter, console SDK connection, ROM pipeline, emulator farm, or hardware validation is currently verified. Proprietary console development requires applicable platform-holder authorization and licensed SDK access.

## Operating System Studio

NEXUS is also being architected to create and maintain operating systems and OS distributions: Linux-based systems, embedded images, AOSP-derived builds for supported devices, RTOS and microkernel research, and original educational kernels. The studio will use a governed upstream-source registry rather than indiscriminately copying public repositories. Every dependency must be pinned to an immutable revision and reviewed for license, provenance, security, maintenance, and redistribution obligations.

Architecture: `docs/architecture/OPERATING_SYSTEM_STUDIO.md`

**Status:** Architecture only. No OS image build, boot test, hardware validation, or upstream repository import is claimed as complete.

## Capability Harvest and NEXUS AI Control Plane

NEXUS is being designed to discover and evaluate reusable engineering capabilities across public repositories and authorized vendor ecosystems. Candidate domains include AI agents and model routing, retrieval and knowledge systems, software engineering, OS and console development, creative pipelines, automation, security, analytics, and infrastructure.

External projects are not blindly copied. Each capability must pass source provenance, license, security, dependency, sandbox, benchmark, and integration review. AI tools operate under external least-privilege policy enforcement and human approval for sensitive actions.

Architecture: `docs/architecture/CAPABILITY_HARVEST_AND_INTEGRATION_FRAMEWORK.md`

**Status:** Architecture and candidate reference catalog only. No blanket repository import or full capability integration is claimed.


### Capability registry API foundation

NEXUS CORE now includes project-scoped capability/source registry contracts, database schema, and authenticated API routes for registering immutable upstream revisions, registering capability packs, reviewing license/security metadata, and requesting lifecycle transitions. Registry writes are audited, new sources always begin pending review, and composite foreign keys enforce project isolation.

API routes are defined in `src/capabilities/routes.ts`. Migration: `database/migrations/005_capability_registry.sql`.

**Implementation boundary:** no repository cloning, isolated evaluation, SBOM generation, security scanning, or verified integrations are claimed. Those require the next worker/evidence pipeline and successful test execution.


### Tor and dark-web discovery foundation

NEXUS CORE includes a project-scoped curated directory for public Tor v3 onion website references, with strict URL validation, full-text search, human moderation, and audit logging. It does not currently connect to Tor, crawl onion sites, or verify that a listed site is live. See `docs/architecture/TOR_DARK_WEB_DISCOVERY.md`.


### VPN Studio, Developer Lab, and AI Casting

NEXUS CORE now defines typed contracts for user-managed VPN profiles (WireGuard/OpenVPN and supported provider adapters), explicit connection toggles, isolated developer experiments, and paired casting sessions for Google Cast, Miracast, AirPlay, DLNA, and a NEXUS Web Receiver. These are architecture/contracts only: no VPN tunnel or casting session is currently operational. See `docs/architecture/VPN_STUDIO_AND_DEVICE_CASTING.md`.


The VPN Studio foundation now includes authenticated, project-scoped VPN profile APIs and queued connection-intent records. Profiles start disconnected; enable/disable requests are not reported as connected until a trusted device agent verifies native tunnel state. See `docs/architecture/VPN_STUDIO_AND_DEVICE_CASTING.md`.


### Science & Astronomy Studio and NEXUS Media Center

NEXUS now has architecture and validation contracts for human-guided scientific development, astronomy and space-science projects, full-screen authorized television/radio playback, and rights-aware free-film discovery. Candidate repositories and public data sources are documented for review; no third-party code or media streams are automatically imported. Science jobs default to offline sandboxing, and film playback requires human confirmation and item-level rights evidence. See `docs/architecture/SCIENCE_ASTRONOMY_AND_MEDIA_CENTER.md`.


### 100-Helper Workforce and Auto-Continuation

NEXUS CORE now defines a ranked catalogue of 100 specialist helper roles, natural-language domain routing, task/step contracts, approval classification, and a bounded auto-continuation decision engine. The engine pauses for human approval, unresolved blockers, disabled continuation, or exhausted budgets. Persistent orchestration workers and live multi-model execution remain future implementation work. See `docs/architecture/100_HELPER_WORKFORCE_AND_AUTO_CONTINUATION.md`.


### Interface Themes and Repository Intelligence

NEXUS now defines eight interface theme presets (Nebula Command, Aurora Glass, Obsidian Studio, Cyberpunk Neon, Solar Flare, Deep Ocean, Minimal Light, and Retro Terminal), plus typed repository registration and conservative update-policy contracts. Dependabot is configured to propose weekly npm and GitHub Actions dependency updates for this repository. Cross-repository continuous monitoring requires explicit provider installation and runtime credentials; repository changes remain reviewable pull requests and are not auto-merged or deployed. See `docs/architecture/INTERFACE_THEMES_AND_REPOSITORY_AUTOMATION.md`.


### Universal Plugin Discovery and Integration

NEXUS now includes a typed, cross-domain discovery catalogue of 17 high-value upstream repositories covering MCP, AI orchestration, durable workflows, automation, observability, evaluation, retrieval, supply-chain security, astronomy, notebooks, media, smart-home and project management. All candidates are explicitly marked `discovered`; none are claimed as installed or approved. The integration program requires immutable revisions, exact license/NOTICE review, SBOM and security scanning, sandbox evaluation, typed adapters, least-privilege scopes and human approval. See `docs/architecture/UNIVERSAL_PLUGIN_DISCOVERY_AND_INTEGRATION.md`.


### MCP Plugin Gateway foundation

Added authenticated endpoints `GET /v1/plugins/catalog` and `POST /v1/plugins/policy/preview`, plus typed MCP server/tool contracts. The policy evaluator defaults to deny: unapproved servers and missing scopes are blocked; read-only tools may proceed only with granted scopes; external writes, financial actions, destructive operations, physical-device controls and code execution require explicit human approval. The preview API cannot self-assert server trust, permissions or approval; it fails closed until server registrations and grants are persisted. This is a policy foundation, not a live MCP transport or installed server runtime.


### Persistent MCP server registry foundation

Added migration `008_mcp_plugin_registry.sql` and project-scoped endpoints to list and register MCP servers and submit an approval decision. New registrations require an immutable revision and always begin pending; requested scopes are stored separately from granted permissions. Approval requires an authenticated human owner/admin and license, SBOM and security evidence references, with an audit event. The routes record configuration only: they do not launch local processes, connect to remote servers, verify evidence contents, or grant tool scopes. Migration execution and database integration tests remain pending.
