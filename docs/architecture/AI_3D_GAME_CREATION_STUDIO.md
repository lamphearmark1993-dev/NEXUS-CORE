# NEXUS 3D & Game Creation Studio

**Status:** Architecture specification and implementation plan. This document does not mean any external 3D provider, Unity Editor, Unreal Editor, Blender installation, GPU worker, or cloud service is connected or operational.

## Product objective

Enable a user to describe a 3D asset, scene, interactive experience, or complete game in natural language and have NEXUS plan, generate, assemble, implement, test, repair, package, and document the result. Support both assisted workflows and high-autonomy workflows, while retaining user control over project scope, costs, publishing, licenses, and destructive actions.

The product must optimize for dependable results rather than promise that arbitrary creative or engineering tasks will always be flawless. Every deliverable receives validation evidence and a clear status.

## User-facing modes

1. **3D Asset Studio** — text-to-3D, image-to-3D, multi-view-to-3D, mesh editing, materials, PBR textures, UVs, retopology, remeshing, decimation, LODs, rigging, animation, collision meshes, export, and asset inspection.
2. **World Builder** — terrain, biomes, vegetation, roads, buildings, interiors, cities, dungeons, lighting, weather, atmosphere, set dressing, procedural placement, and world streaming.
3. **Character & Animation Lab** — character concepts, body/face variants, clothing, skeletons, skinning, retargeting, locomotion, facial animation, motion capture cleanup, and animation state machines.
4. **Unity Game Studio** — project creation, C# gameplay systems, scenes, prefabs, ScriptableObjects, UI Toolkit/uGUI, Shader Graph, physics, navigation, audio, input, multiplayer, platform configuration, build and test automation.
5. **Unreal Game Studio** — project creation, C++ and Blueprint systems, levels, actors, materials, PCG graphs, Niagara, MetaSounds, Sequencer, animation, UI, physics, networking, profiling, packaging, and automation tests.
6. **Blender & DCC Workbench** — procedural modeling, Geometry Nodes, Python automation, mesh cleanup, UVs, baking, rigging, animation, render setup, and interchange.
7. **Game Design & Production** — game design documents, mechanics, progression, quests, narrative, dialogue, economy, accessibility, localization, production plans, asset lists, and acceptance criteria.
8. **AI Game QA** — static checks, import validation, asset budgets, play-mode/PIE tests, simulated input, screenshots, performance profiling, regression tests, and defect repair.
9. **Project Generator** — scaffold a complete, version-controlled project with folder structure, source files, assets, documentation, tests, and reproducible build instructions.

## Natural-language request contract

Every user request is converted into a structured, editable Project Brief before execution:

- Goal, genre/use case, target audience, reference material, and intended experience.
- Target engine and exact version; target platforms and minimum hardware.
- Visual style, art direction, camera, scale, color, lighting, and fidelity.
- Gameplay loop, controls, mechanics, systems, narrative, and accessibility.
- Multiplayer, networking, backend, persistence, and online-service requirements.
- Performance budgets: frame rate, memory, draw calls, triangles, texture sizes, load times, and package size.
- Deliverable list, formats, milestones, acceptance tests, and export destinations.
- Budget ceiling, provider preferences, allowed external services, data restrictions, and license requirements.

NEXUS should infer safe defaults for non-critical omissions and label them as proposed defaults. Ask one focused clarification only when an unresolved choice materially changes cost, platform, safety, or architecture. Keep the brief editable and record all changes.

## Orchestration architecture

### 1. Creative Director / Requirements Agent
Turns user language and references into a versioned brief, style guide, gameplay specification, asset manifest, technical constraints, and measurable acceptance criteria.

### 2. Planner / Dependency Graph
Builds a directed acyclic task graph. Tasks include prerequisites, inputs, expected outputs, resource estimates, provider constraints, retries, and acceptance tests. Independent tasks may run in parallel; dependent tasks wait for verified outputs.

### 3. Specialist agents
- 3D modeling and topology
- Materials, textures, UVs, and baking
- Character, rigging, and animation
- Environment and procedural world generation
- Gameplay programming and architecture
- Unity editor operations
- Unreal editor operations
- Blender/DCC operations
- Audio and dialogue
- Build engineering and platform compliance
- QA, performance, accessibility, and security
- Documentation and release packaging

Agents operate with scoped tools and project permissions. They cannot approve their own restricted actions.

### 4. Provider Router
A provider-neutral adapter layer selects an approved generator based on task type, quality, topology, style, output formats, latency, cost, data policy, and availability. Keep at least one alternate provider where practical. Never silently send private or unreleased project data to a third party.

Initial provider candidates to evaluate (not connected or endorsed by this specification):
- Tripo API: text/image/multi-view generation, texturing, segmentation, retopology, rigging, and animation.
- Meshy API: 3D Agent, text/image generation, game asset workflows, texturing, rigging, animation, and FBX/GLB export.
- Hyper3D Rodin API: text/image-to-3D, PBR texturing, mesh controls, and GLB/FBX/OBJ/USDZ/STL outputs.
- Additional providers may be added after API, security, output quality, licensing, retention, pricing, and reliability review.

Implement provider capability discovery and a common job contract. Do not hard-code one provider's model names or request schema into the product domain.

### 5. Asset Pipeline
Normalize incoming outputs into a canonical asset record containing:
- Asset ID, project ID, source job ID, version, prompt/brief revision, references, and creator/agent.
- Provider/model/version, generation settings, timestamps, and usage/cost evidence.
- File hashes, formats, dimensions, polygon/vertex counts, UV channels, material slots, texture dimensions, skeleton/animation metadata, and dependencies.
- License/rights status, source provenance, data classification, and review state.
- Engine import profiles and validation results.

Preserve source files and generated outputs separately. Never overwrite a user's source asset without explicit approval. Support deterministic naming, versioning, rollback, and duplicate detection.

### 6. Engine Adapters
Use isolated adapters with version detection and capability checks.

**Unity adapter**
- Unity 6+ initial target, version-specific capability map.
- Use the current Unity CLI and its supported editor automation/MCP mode where available; do not rely on deprecated in-editor MCP integrations.
- Create/open projects; inspect scenes, GameObjects, components, assets, packages, settings, logs, and build targets.
- Generate/edit C# scripts, prefabs, scenes, ScriptableObjects, UI, materials, shaders, animation controllers, and test fixtures.
- Import FBX, glTF/GLB, textures, audio, and other supported formats with explicit import presets.
- Run compilation, EditMode/PlayMode tests, builds, and automated scene inspection.

**Unreal adapter**
- Version-aware Unreal Editor adapter; UE 5.9 is a research target, not a hard dependency.
- Use Unreal MCP when available, with an explicit experimental-feature warning and compatibility checks.
- Use Python Editor scripting, Blueprints, C++, editor automation, and project-specific toolsets.
- Generate/edit actors, levels, materials, PCG graphs, Niagara systems, MetaSounds, Sequencer tracks, animation, widgets, and project settings.
- Run automation tests, Blueprint compilation, map/content validation, profiling, screenshot capture, and packaging.

**Blender adapter**
- Headless and interactive Blender automation through Python and versioned scripts.
- Support mesh operations, Geometry Nodes, materials, UVs, rigging, animation, baking, rendering, and export.
- Run background validation and produce logs and preview renders.

An adapter must report its exact engine version, plugin state, connection status, supported actions, and last successful health check. Do not represent an adapter as connected until a live check passes.

### 7. Workspace Execution
Run editor operations and untrusted generated scripts in isolated, disposable workers. Separate:
- orchestration/API services;
- asset processing workers;
- Unity/Unreal/Blender editor workers;
- GPU generation/inference workers;
- build/test workers;
- artifact storage and project source control.

Use per-project workspaces, least-privilege credentials, resource quotas, network egress allowlists, job timeouts, artifact scanning, and cleanup policies. Never run arbitrary user- or model-generated code on the API host. Require explicit approval before provisioning paid compute, cloud VMs, GPU instances, or external services.

## Quality and reliability gates

Every stage returns machine-readable validation plus human-readable evidence.

### 3D asset gates
- File integrity and successful import.
- Mesh non-manifold/self-intersection checks where applicable.
- Polygon and texture budgets; UV presence/overlap policy.
- Normal/tangent/material checks and missing-texture detection.
- Scale, pivot, orientation, naming, and collision validation.
- Rig hierarchy, skin weights, animation clips, and retarget compatibility.
- LOD generation and visual comparison.
- License/provenance and export-format checks.

### Scene and world gates
- No missing references or broken assets.
- Valid lighting, collision, navigation, streaming, and spawn points.
- Procedural generation seed and reproducibility metadata.
- Performance budgets for geometry, draw calls, materials, memory, and load time.
- Screenshot and scene-diff regression checks.

### Game gates
- Compile/build success.
- Unit, integration, functional, smoke, and regression tests.
- Simulated keyboard/mouse/controller input and representative user journeys.
- Save/load, pause/resume, scene transitions, accessibility, and localization checks.
- Multiplayer authority, replication, reconnect, and failure tests where relevant.
- Crash logs, frame-time profiles, memory, CPU/GPU, and package-size budgets.
- Platform-specific validation before claiming a build is shippable.

### Repair loop
1. Capture failure, logs, screenshot, trace, and reproducible test case.
2. Classify root cause and identify the smallest safe change.
3. Generate a patch on a working branch or disposable workspace.
4. Re-run the failing test plus relevant regression suite.
5. Compare output against the acceptance criteria and prior artifact.
6. Present unresolved issues and request human review when needed.

Do not allow infinite repair loops. Bound retries, compute, wall-clock time, and provider spend. Escalate when confidence is low or repeated repairs fail.

## Safety, ownership, privacy, and commercial controls

- The user retains ownership of their original projects and creator-owned IP under the project's governing terms; a provider's license and terms must be reviewed separately.
- Record provider terms, output rights, training/data-use policy, retention, and attribution obligations per asset/job.
- Do not scrape, reproduce, or train on copyrighted game assets or proprietary source code without authorization.
- Use reference images only within the user's rights and provider policy.
- Do not upload private repositories, unreleased assets, credentials, or personal data to external services without explicit scope and approval.
- Require human approval for paid generation above configured limits, subscriptions, cloud provisioning, external publishing, store submissions, deleting/overwriting source projects, licensing commitments, and production release.
- Keep immutable audit records of agent actions, provider calls, approvals, artifacts, costs, and test evidence.
- AI-generated code and scripts are untrusted until sandboxed, reviewed, and tested.

## Suggested API domains

These are proposed routes; they are not implemented by this specification.

- `POST /v1/projects/:projectId/creative/briefs`
- `GET /v1/projects/:projectId/creative/briefs/:briefId`
- `POST /v1/projects/:projectId/creative/jobs`
- `GET /v1/projects/:projectId/creative/jobs/:jobId`
- `POST /v1/projects/:projectId/creative/jobs/:jobId/cancel`
- `GET /v1/projects/:projectId/creative/providers`
- `POST /v1/projects/:projectId/assets/generate`
- `GET /v1/projects/:projectId/assets`
- `POST /v1/projects/:projectId/assets/:assetId/validate`
- `POST /v1/projects/:projectId/engines/unity/connect`
- `POST /v1/projects/:projectId/engines/unreal/connect`
- `POST /v1/projects/:projectId/engines/blender/connect`
- `POST /v1/projects/:projectId/engines/:engine/tasks`
- `GET /v1/projects/:projectId/engines/:engine/health`
- `POST /v1/projects/:projectId/builds`
- `GET /v1/projects/:projectId/builds/:buildId`
- `POST /v1/projects/:projectId/qa/runs`
- `GET /v1/projects/:projectId/qa/runs/:runId`

All routes require authentication, project membership, schema validation, idempotency for writes, resource limits, audit events, and policy evaluation. Provider credentials must be held in a server-side secret vault, never returned to clients.

## Initial implementation status

The current feature branch contains:
- Zod contracts for creative briefs, job requests, engine identifiers, lifecycle states, and bounded asset metadata.
- Project-scoped brief create/list APIs and job create/list/detail APIs. Job writes validate membership, optional brief ownership, idempotency, request digests, bounded retry settings, and append audit events in the same transaction.
- Migration `003_creative_studio.sql` for creative briefs/jobs/assets, provider and engine connection status, artifacts, and QA run metadata.
- OpenAPI paths and request schemas for the initial brief/job endpoints.
- Unit tests for brief/job validation and Meshy adapter behavior.
- A server-side Meshy API v2 client for text-to-3D task creation and task polling, using bounded model/format options, response validation, request timeouts, and sanitized provider errors. Meshy credential configuration is optional and integration status reports configured-but-not-connected rather than connected.
- Internal worker-queue primitives claim jobs concurrently with PostgreSQL SKIP LOCKED, maintain leases and heartbeats, transition job states, bound retries, recover expired leases, and append audit events.

**Not yet implemented or verified:** database migration execution, passing CI, a continuously running background worker, approval-aware provider billing, Meshy API key configuration, live provider calls, downloaded artifact storage, asset validation workers, Blender execution, Unity/Unreal connections, UI, and runtime game builds. The Meshy client must only be invoked by a worker after cost and data-use policy checks and any required human approval.

## Phased implementation

### Phase A — Contracts and foundation
- Finalize Project Brief, job graph, asset metadata, provider adapter, engine adapter, and QA schemas.
- Add architecture decision records, threat model, cost model, and licensing/provenance model.
- Add migration for creative jobs, assets, provider connections, engine connections, artifacts, and QA runs.
- Implement status, cancellation, retries, and audit lifecycle.

**Acceptance:** schema tests, project isolation tests, idempotency tests, permission tests, and migration rollback/upgrade tests.

### Phase B — 3D asset generation
- Implement provider adapter interface and mock provider for tests.
- Add one live provider only after API credentials and terms are explicitly configured.
- Support text/image input, async job polling, artifact download, validation, and asset catalog.
- Add provider comparison harness using a fixed benchmark prompt set.

**Acceptance:** reproducible provider tests, validated export/import, cost accounting, provenance, and failure/retry tests.

### Phase C — Blender processing pipeline
- Add isolated Blender worker and scripts for inspection, cleanup, LODs, UV checks, materials, rigging metadata, and export.
- Add preview renders and artifact versioning.

**Acceptance:** repeatable headless test scenes, no API-host code execution, and artifact integrity tests.

### Phase D — Unity adapter
- Add Unity CLI detection, project inspection, asset import, scene/script operations, compilation, tests, and build jobs.
- Build an initial generated 3D demo project from a user brief.

**Acceptance:** clean project creation, asset import, compile, PlayMode tests, and reproducible build on a documented Unity version.

### Phase E — Unreal adapter
- Add Unreal version detection, MCP/Python capability checks, project inspection, asset import, Blueprint/C++ workflows, PCG, automation, profiling, and packaging.
- Treat experimental MCP features as optional and isolate them behind capability flags.

**Acceptance:** generated test map, successful asset import, Blueprint/C++ validation, automation tests, and reproducible packaged build on a documented engine version.

### Phase F — Full game generation and QA
- Add game templates, gameplay-system recipes, world generation, UI/audio systems, save/load, multiplayer templates, and game-specific test plans.
- Add multi-agent repair loop with bounded retries and human review.

**Acceptance:** at least one small complete game generated from a brief, passing automated test suite, documented performance profile, and human acceptance review.

### Phase G — Production operations
- Add workspace dashboards, collaboration, source control, artifact retention, build farm, GPU scheduler, monitoring, backup/restore, and release workflows.
- Add Android 16 companion control and review workflows only after device/runtime validation.

**Acceptance:** security review, load tests, recovery drill, provider outage handling, cost controls, release checklist, and explicit owner approval.

## Definition of done

A feature is complete only when implementation, automated tests, security review, documented limitations, and evidence are available. A generated asset is not "game-ready" until it passes the target project's import and runtime constraints. A game is not "finished" until the agreed acceptance suite and human review pass. A successful prompt response is not evidence of a working Unity or Unreal project.
