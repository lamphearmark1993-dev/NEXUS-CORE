# NEXUS CORE Implementation Roadmap

**Status:** Proposed execution plan. Dates, stack selections, and completion claims require validation.

## Phase 0 — Repository and engineering controls

- Preserve architecture, threat model, API scope, schema draft, and acceptance criteria.
- Use focused feature branches and pull requests.
- Add CI checks, dependency review, secret scanning, and documented release gates.
- Keep this public repository free of credentials, private user data, and confidential commercial material.

**Exit evidence:** CI run linked to a commit; repository security controls reviewed; branch workflow documented.

## Phase 1 — Contract and stack decisions

- Select server language/framework and package manager.
- Select PostgreSQL migration and query strategy.
- Define OIDC issuer, audience, token validation, session revocation, and local development identity strategy.
- Publish OpenAPI 3.1 contract and shared error envelope.
- Define request correlation and idempotency semantics.

**Exit evidence:** Approved ADRs, reproducible local setup, API contract linting.

## Phase 2 — Secure API skeleton

- Implement health/readiness endpoints with no sensitive data.
- Implement configuration validation and structured redacted logging.
- Add request IDs, bounded payloads, rate-limit hooks, and centralized error handling.
- Fail closed if required security configuration is absent.
- Do not add a development bypass to protected routes.

**Exit evidence:** Unit tests, startup-failure tests, and API contract tests.

## Phase 3 — Identity and authorization

- Integrate the selected OIDC provider.
- Validate issuer, audience, signature, expiry, and allowed algorithms.
- Implement project-scoped authorization and membership lifecycle.
- Add cross-project isolation tests.
- Add session revocation and least-privilege policy evaluation.

**Exit evidence:** Authentication integration tests and complete authorization matrix tests.

## Phase 4 — Durable domain records

- Implement projects, memberships, work items, and transactional state transitions.
- Add database migrations, constraints, indexes, and backup/restore procedures.
- Enforce project scope in server-side queries and, where appropriate, database row-level security.

**Exit evidence:** Migration tests, concurrency tests, and isolation tests.

## Phase 5 — Approval and audit

- Store immutable action payloads and canonical digests.
- Enforce approval expiry, actor separation, replay protection, and idempotency.
- Record correlated audit events with integrity verification.
- Ensure approval and execution transitions are transactionally safe.

**Exit evidence:** Tamper, expiry, replay, duplicate-request, and audit-integrity tests.

## Phase 6 — AI and external integrations

- Add provider-neutral adapters with explicit project and data scopes.
- Treat external content and model output as untrusted input.
- Use tool allowlists, output validation, human approval gates, and per-integration disconnect controls.
- Do not claim an integration is connected until credentials and a live health check are verified.

**Exit evidence:** Prompt-injection tests, scope tests, and provider failure tests.

## Phase 7 — Quantum and virtual compute

- Implement a bounded state-vector quantum simulator with explicit qubit, gate, shot, and operation limits.
- Generate workspace-scoped virtual compute manifests without implicit cloud provisioning.
- Add simulation correctness tests and resource isolation before production worker deployment.

**Exit evidence:** Bell-state and gate tests, 20-qubit resource-limit tests, workspace authorization tests, and explicit provider provisioning approval gates.

## Phase 8 — AI 3D & Game Creation Studio

### 8.1 Contracts and orchestration
- [Initial implementation] Added Zod contracts for creative briefs, job requests, engine identifiers, lifecycle states, and bounded asset metadata.
- [Initial implementation] Added project-scoped creative brief creation/list endpoints and creative job create/list/detail endpoints.
- [Initial implementation] Job creation enforces active project membership, optional brief ownership, idempotency, request digests, bounded priority/attempts, and atomic audit events.
- [Initial implementation] Added migration `003_creative_studio.sql` for briefs, jobs, assets, provider/engine connection state, artifacts, and QA records.
- [Initial implementation] Added OpenAPI descriptions and unit tests for contract validation.
- [Outstanding] Implement provider-neutral 3D generation contracts and engine-neutral project operations.
- [Initial implementation] Added internal worker queue primitives for concurrent job claiming with PostgreSQL SKIP LOCKED, worker leases/heartbeats, running/completion/failure transitions, bounded retry counts, expired-lease recovery, and transactional audit events.
- [Outstanding] Add job cancellation, continuously running worker process, worker execution isolation, quotas, and approval-aware task dispatch.
- [Outstanding] Execute migration and API integration tests against PostgreSQL; verify CI.

### 8.2 3D asset generation
- [Initial implementation] Added a server-side Meshy API v2 text-to-3D client with bounded prompt/model/format options, task polling, response validation, timeouts, and sanitized error handling.
- [Initial implementation] Added optional server-side MESHY_API_KEY configuration and a non-secret integration status that distinguishes configured from connected.
- [Outstanding] Add Meshy image/multi-image and processing workflows; add Tripo v3 and Rodin adapters behind the common provider contract.
- [Outstanding] Evaluate providers against a fixed benchmark set and cost/rights/data-retention criteria.
- [Outstanding] Implement mock provider for CI, provider usage/cost accounting, task worker, artifact downloads, provenance, validation, and asset catalog.
- A configured API key alone must not trigger paid generation; the worker must enforce project policy, budget, and any required human approval.

### 8.3 Blender processing
- Build an isolated Blender worker for mesh inspection, cleanup, UV/material checks, LODs, rigging metadata, rendering, and export.
- Keep arbitrary scripts away from the API host; enforce worker quotas and artifact scanning.

### 8.4 Unity adapter
- Integrate a version-aware Unity CLI workflow, using the current supported CLI/MCP capabilities rather than deprecated editor MCP components.
- Support project inspection, asset import, scene and script generation, compilation, EditMode/PlayMode tests, and reproducible builds.

### 8.5 Unreal adapter
- Integrate version-aware Unreal Editor automation using supported MCP, Python, Blueprints, C++, and automation frameworks.
- Keep experimental MCP capabilities behind feature flags and compatibility checks.
- Support level/asset creation, PCG, materials, Niagara, Sequencer, profiling, tests, and packaging.

### 8.6 Complete game generation and QA
- Add templates for gameplay systems, UI, audio, save/load, progression, narrative, accessibility, localization, and multiplayer.
- Implement bounded failure diagnosis and repair loops.
- Require compile/build, functional, regression, performance, platform, and human acceptance evidence.

**Exit evidence:** A complete small game generated from a natural-language brief, imported into the selected engine, compiled, tested, packaged, and reviewed. Provider and editor integrations must have live health-check evidence. No flawless-output guarantee is made.

## Phase 9 — Clients and platform validation

- Build web and desktop clients against the versioned API.
- Build Android client with Android 16 / API 36 as the target.
- Test secure storage, session revocation, network failures, and upgrade behavior on emulator and physical hardware.
- Add owner-facing creative studio interfaces, job progress, asset preview, engine connection state, QA evidence, and approval prompts.

**Exit evidence:** Reproducible build artifacts and recorded device test results.

## Phase 10 — Production readiness

- Complete threat-model review, penetration testing, monitoring, incident response, recovery objectives, backup/restore, deployment rollback, and owner approval.
- Keep production deployment separate from development commits.
- Validate GPU/compute quotas, provider outage behavior, data retention, asset rights, and cost controls.

**Exit evidence:** Signed release checklist and explicit owner authorization.


## Phase 8.7 — 2D, retro consoles, and authorized game recreation

- [Architecture added] Added `docs/architecture/2D_RETRO_CONSOLE_GAME_STUDIO.md` defining 2D game production, an extensible engine registry, SNES/N64 homebrew workflows, and rights-aware remake/port/clean-room compatibility workflows.
- [Outstanding] Extend creative contracts with 2D genres, asset types, target platform/console, engine adapter, input model, build profile, and rights/provenance declarations.
- [Outstanding] Implement 2D asset import, sprite slicing/atlas packing, tile/palette validation, animation checks, and original asset provenance.
- [Outstanding] Implement Godot 2D vertical slice first, then Unity 2D; evaluate Defold, GameMaker, Unreal Paper 2D, SDL, LÖVE, Phaser, MonoGame, Pygame, and additional frameworks through versioned adapters.
- [Outstanding] Build a reproducible SNES PVSnesLib toolchain container, original homebrew template, ROM build, asset checks, emulator tests, and optional separately evidenced hardware tests.
- [Outstanding] Build a reproducible N64 libdragon toolchain container, original homebrew template, ROM build, asset/performance checks, emulator tests, and optional separately evidenced hardware tests.
- [Outstanding] Add rights-aware workflows for original genre-inspired games, authorized remakes, authorized ports, and clean-room compatibility implementations. A supplied ROM/file is not proof of reproduction or distribution rights.
- [Outstanding] Integrate these targets with isolated workers, artifact storage, cost/approval controls, audit history, CI, and QA evidence.
- **Exit evidence:** Passing end-to-end original 2D game build; passing SNES and N64 homebrew ROM builds and emulator tests; and a documented authorized port with parity tests. Emulator results must not be represented as physical hardware tests.


## Phase 8.8 — Universal console platform

- [Architecture added] Added `docs/architecture/UNIVERSAL_CONSOLE_PLATFORM.md` with a broad console/handheld catalogue, target adapter contract, access states, closed-console workflow, retro homebrew candidates, and separate emulator/devkit/retail/certification evidence.
- [Outstanding] Add typed platform registry and adapter capability contracts, including hardware revisions, toolchain versions, rights/access status, asset profiles, build targets, and QA evidence.
- [Outstanding] Prioritize public and maintained homebrew toolchains for NES, Game Boy/Color, GBA, SNES, Genesis, PS1, N64, DS, PSP, and Dreamcast after legal/license and reproducibility review.
- [Outstanding] Research GameCube/Wii and other legacy platforms separately; do not use leaked or restricted SDKs.
- [Outstanding] Implement authorized console SDK connections for Switch/Switch 2, PlayStation 4/5, and Xbox One/Series only after platform-holder approval and verified licensed access.
- [Outstanding] Build isolated per-toolchain images, asset converters, emulator test runners, artifact storage, hardware test records, and a live compatibility matrix.
- **Exit evidence:** Each target progresses independently from reproducible hello-world build to original sample game, emulator tests, devkit/retail hardware tests where available, and certification evidence for closed platforms. No platform inherits another platform's validation status.


## Phase 8.9 — Operating System Studio

- [Architecture added] Added `docs/architecture/OPERATING_SYSTEM_STUDIO.md` defining OS/distribution families, the build pipeline, architecture profiles, source-intake governance, upstream candidate ecosystem, security boundaries, and acceptance criteria.
- [Outstanding] Implement a typed upstream source registry with immutable source revisions, repository hosting metadata, SPDX license review state, security/maintenance metadata, dependencies, patch provenance, SBOM links, and artifact hashes.
- [Outstanding] Add OS build profile contracts for x86_64 UEFI, AArch64, RISC-V, embedded Linux, and explicitly supported AOSP devices.
- [Outstanding] Implement isolated build workers and reproducible toolchain containers; pin every compiler, package, source revision, and build input.
- [Outstanding] Build the first x86_64 UEFI Linux developer image using Buildroot or Yocto; boot in QEMU, run smoke tests, generate SBOM/provenance, and retain logs and image hashes.
- [Outstanding] Add AArch64 VM profile, then a selected development-board profile after hardware/firmware/driver verification.
- [Outstanding] Prototype an original educational kernel separately from the practical distribution pipeline.
- [Outstanding] Add security scanning, license compliance checks, signed artifact manifests, update/rollback tests, and human-controlled release gates.
- **Exit evidence:** reproducible clean-checkout build, reviewed licenses for every included component, successful VM boot and tests, SBOM/provenance, vulnerability report, and owner approval before distribution. No OS or hardware support is claimed from architecture documentation alone.


## Phase 8.10 — Capability Harvest and NEXUS AI Control Plane

- [Architecture added] Added `docs/architecture/CAPABILITY_HARVEST_AND_INTEGRATION_FRAMEWORK.md` covering repository discovery, capability extraction, license/provenance/security review, capability-pack lifecycle, AI orchestration, tool policy, sandboxing, observability, and staged integration.
- [Outstanding] Implement typed capability/source manifests and lifecycle enums; persist immutable upstream revisions, license review, dependency graph, security status, SBOM, and provenance.
- [Outstanding] Implement source discovery connectors for GitHub and additional public forges; distinguish discovered references from approved code.
- [Outstanding] Implement isolated clone/build/test workers with default-deny network, resource limits, artifact scanning, and reproducible build records.
- [Outstanding] Implement model gateway, agent orchestrator, tool registry, policy decision point, approval service, scoped memory, eval harness, and OpenTelemetry-compatible tracing.
- [Outstanding] Integrate capability packs into OS Studio, Console Studio, Creative Studio, and development workflows through stable contracts.
- **Exit evidence:** complete manifests, reviewed licenses, pinned source revisions, SBOM/provenance, security and regression tests, benchmark results, and owner approval. Architecture documents alone do not establish implementation or production readiness.


## Phase 8.11 — Capability Registry Foundation

- [Implemented in branch] Added `src/capabilities/contracts.ts` with strict Zod contracts for upstream source manifests and capability packs.
- [Implemented in branch] Added `database/migrations/005_capability_registry.sql` with upstream source, capability pack, source-link, and evidence tables.
- [Implemented in branch] Added `tests/unit/capability-contracts.test.ts` for immutable revision hashes, HTTPS source URLs, license evidence, safe sandbox defaults, and production eligibility gates.
- [Outstanding] Add authenticated project-scoped or platform-admin API routes for source/capability registration and discovery; enforce role authorization and audit every state change.
- [Outstanding] Add transition service that prevents lifecycle promotion without required license, security, SBOM, and test evidence.
- [Outstanding] Execute migration in a disposable test database and run typecheck, unit tests, and integration tests.
- [Outstanding] Add curated candidate source records only after exact upstream revision and license metadata are verified.
- **Current limit:** source intake and capability registry are not yet connected to a repository cloning/evaluation worker; no external code is fetched or executed by this registry foundation.


## Phase 8.12 — Capability Registry API

- [Implemented in branch] Registered authenticated project-scoped capability routes for source listing/registration, capability listing/registration, human source review, and capability lifecycle review.
- [Implemented in branch] Enforced project membership locks during mutations, owner/admin restrictions for review actions, immutable source revision requirements, and audit events.
- [Implemented in branch] Added composite project-scoped foreign keys so capability packs cannot reference upstream sources belonging to another project.
- [Implemented in branch] New source submissions are always persisted as pending review, regardless of approval claims in the submitted manifest.
- [Outstanding] Implement evidence ingestion from a trusted isolated evaluator; do not accept client-submitted claims as proof of a successful build or security scan.
- [Outstanding] Implement isolated repository acquisition and evaluation workers, with pinned revisions, egress allowlists, quotas, SBOM generation, license/security scanning, and reproducible artifacts.
- [Outstanding] Run database migrations and automated tests in CI; the repository currently has no confirmed CI workflow result for this work.
- **Current limit:** the registry API does not clone or execute external repositories and cannot mark a capability verified without stored evidence.


## Phase 8.13 — Tor and Dark-Web Discovery

- [Implemented in branch] Added strict v3 onion website input/search/review contracts and tests.
- [Implemented in branch] Added project-scoped curated directory API with pending-review submissions, approved-only search, owner/admin moderation, and audit events.
- [Implemented in branch] Added PostgreSQL full-text search and project-scoped directory storage in migration 006.
- [Outstanding] Add trusted public directory adapters and provenance capture.
- [Outstanding] Add an isolated Tor transport and metadata-only fetcher with no arbitrary clearnet fallback, no script execution, bounded response sizes, and no automatic interactions.
- [Outstanding] Add content sanitization, malware scanning, prompt-injection isolation, abuse moderation, and stale-link verification.
- **Current limit:** no Tor daemon, proxy, live onion fetching, crawling, or automatic indexing is implemented. The directory is curated metadata only.


## Phase 8.14 — VPN Studio, Developer Lab, and AI Casting

- [Implemented in branch] Added strict contracts for VPN providers/profiles, explicit on/off requests, and encrypted secret references for custom configurations.
- [Implemented in branch] Added an isolated Developer Lab contract that hard-denies production access and destructive operations.
- [Implemented in branch] Added receiver/session contracts for Google Cast, Miracast, AirPlay, DLNA, and NEXUS Web Receiver, with pairing required for sensitive content.
- [Implemented in branch] Added unit tests for VPN defaults, custom secret references, lab isolation, and casting privacy rules.
- [Outstanding] Implement native OS tunnel adapters, provider authorization, encrypted secret storage, peer provisioning, and real connection-state verification.
- [Outstanding] Implement Google Cast sender/receiver and Web Receiver, then Miracast/AirPlay/DLNA adapters where supported by platform APIs.
- [Current limit] No VPN is connected and no casting session can be started yet; these commits define contracts and architecture only.


### VPN control-plane vertical slice

- [Implemented in branch] Added project-scoped VPN profile storage and queued connection-intent records in migration 007.
- [Implemented in branch] Added authenticated profile list/create and idempotent enable/disable request APIs.
- [Implemented in branch] Profile creation always starts disconnected/off; API responses distinguish requested state from observed OS tunnel state.
- [Implemented in branch] Secret material is not stored in profile rows or returned by APIs; custom profiles require a `vault://` secret reference.
- [Outstanding] Build secret vault integration and trusted agent command claiming/lease/ack protocol.
- [Outstanding] Build Android VpnService client and native WireGuard tunnel lifecycle, then server provisioning and handshake verification.
- [Outstanding] Add platform-specific adapters for Windows/Linux/macOS and provider integrations.


## Phase 8.15 — Science & Astronomy Studio and NEXUS Media Center

- [Implemented in branch] Added architecture for AI-assisted astronomy, astrophysics, heliophysics, planetary science, orbital mechanics, Earth observation, radio astronomy, and scientific software development.
- [Implemented in branch] Catalogued candidate upstream projects including Astropy, SunPy, Skyfield, SpiceyPy, REBOUND, Stellarium, OpenSpace, astrometry.net, SciPy, Jupyter, OpenHands, Langfuse, and promptfoo. All remain pending immutable-revision, license, dependency, security, and sandbox review.
- [Implemented in branch] Added strict contracts for human-approved science projects and offline-by-default sandbox jobs.
- [Implemented in branch] Added media-source, item-level film-rights, search, and user-confirmed playback contracts. Rights-unverified sources cannot be enabled as recommended free content.
- [Outstanding] Implement science data connectors, notebook/simulation workers, visualizations, and artifact provenance.
- [Outstanding] Implement full-screen TV/radio/film client, authorized M3U/XMLTV and tuner adapters, radio directory integration, and film catalog connectors.
- [Current limit] No science tools have been cloned or integrated; no satellite tuner, TV/radio playback, or movie catalog is operational.


## Phase 8.16 — Ranked 100-Helper Workforce and Auto-Continuation

- [Implemented in branch] Added exactly 100 ranked specialist helper definitions with stable IDs, domains, missions, and activation modes.
- [Implemented in branch] Added task intake, task-step, and continuation-decision validation contracts.
- [Implemented in branch] Added domain-aware helper routing, explicit recommendation routing, and helper exclusions.
- [Implemented in branch] Added approval classification and bounded auto-continuation decisions that stop for approvals, blockers, disabled continuation, terminal states, or exhausted budgets.
- [Implemented in branch] Added unit tests for catalogue integrity, routing, recommendation behavior, approval gates, and continuation stop conditions.
- [Outstanding] Persist tasks, steps, checkpoints, artifacts, budgets, and resume cursors in PostgreSQL.
- [Outstanding] Implement worker leases, multi-model execution, retry/backoff, cancellation, cost accounting, dashboard, and end-to-end verification.
- [Current limit] The 100 helpers are defined and routable in code; they are not 100 live autonomous processes. Auto-continuation is currently a pure decision engine, not a running background service.


## Phase 8.17 — Interface Themes and Repository Intelligence

- [Implemented in branch] Added eight selectable semantic theme presets with Nebula Command as the default.
- [Implemented in branch] Added typed repository registration, update-candidate and sync-run contracts across GitHub, GitLab, Bitbucket, Azure DevOps and local Git provider targets.
- [Implemented in branch] Added conservative update eligibility rules that exclude major dependency updates and high/critical-risk candidates from automatic preparation.
- [Implemented in branch] Added tests for theme catalogue integrity, default/fallback behavior, and repository update safety.
- [Implemented in branch] Added Dependabot weekly npm and GitHub Actions update PR configuration for NEXUS-CORE.
- [Outstanding] Build actual theme-aware client UI and theme picker.
- [Outstanding] Implement persistent repository registry, GitHub App/provider adapters, webhook/polling monitor, isolated update branches, automated checks, SBOM and review dashboard.
- [Important boundary] The connected GitHub listing currently exposes three repositories. NEXUS-CORE is the active development repo; `mmmm` is empty; `awesome-nodejs` needs tree/default-branch inspection. Account-wide monitoring is not active until NEXUS has an explicitly authorized provider installation and runtime credentials.


## Phase 8.18 — Universal Plugin Discovery and Integration

- [Implemented in branch] Added a typed plugin candidate schema and curated 28-repository shortlist across 12 domains, including coding agents, model gateways, local inference, RAG, policy-as-code, secrets management and additional workflow tools.
- [Implemented in branch] Added discovery statuses, integration styles, priorities, license findings, security notes and mandatory immutable-revision/sandbox/human-review flags.
- [Implemented in branch] Added catalogue integrity, discovery-only state, license-note and domain-filter tests.
- [Implemented in branch] Added cross-domain plugin discovery/integration lifecycle documentation.
- [Outstanding] Persist plugin candidates and review evidence in the capability registry.
- [Outstanding] Add official MCP registry ingestion, GitHub metadata/release/license adapters, SPDX extraction, SBOM, scanners and isolated sandbox evaluation.
- [Outstanding] Build plugin discovery, comparison, approval and disable UI; add approved adapter runtime and scheduled upstream monitoring.
- [Boundary] No candidate has been cloned, installed, connected or approved by this catalogue. External code and side effects remain blocked until all gates are passed.


## Phase 8.19 — MCP Plugin Gateway Policy Foundation

- [Implemented in branch] Added MCP server registration and tool descriptor Zod contracts for STDIO and HTTPS transports.
- [Implemented in branch] Added deny-by-default tool invocation policy: server approval, exact granted scopes, and explicit human approval for side effects.
- [Implemented in branch] Added authenticated plugin catalogue and policy-preview API routes and registered them in the Fastify server.
- [Implemented in branch] Added unit tests for transport validation, immutable revisions, scopes, unapproved servers and side-effect approval.
- [Outstanding] Persistent server registry, credential vault, isolated process/container launcher, remote transport/session management, tool execution, audit persistence, egress enforcement, timeouts and output sanitization.
- [Boundary] No MCP server is launched or connected by these changes; no plugin is installed or given account access.


## Phase 8.20 — Persistent MCP Server Registry Foundation

- [Implemented in branch] Added migration `008_mcp_plugin_registry.sql` for project-scoped server records, immutable revisions, requested scopes, network host allowlists and evidence references.
- [Implemented in branch] Added registration/list/review routes with project membership enforcement, human owner/admin approval, pending-by-default state and audit events.
- [Implemented in branch] Registration schema rejects client-supplied approval, requires pinned revisions, validates HTTPS remote endpoints and separates requested scopes from actual grants.
- [Implemented in branch] Added unit tests for immutable revisions, transport validation, scope requests and license/SBOM/security evidence shape.
- [Outstanding] Apply migration in a controlled test database and add authenticated PostgreSQL integration tests.
- [Outstanding] Implement evidence retrieval/verification, independent review workflow, tool discovery, explicit scope-grant records, vault-backed credentials and isolated MCP runtime.
- [Boundary] Registering or approving metadata does not launch or connect a server, validate evidence contents, or authorize individual tool calls.
