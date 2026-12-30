# NEXUS Capability Harvest and Integration Framework

**Status:** Architecture and governance specification. This document does not claim that external repositories have been imported, that every capability exists, or that any integration has passed testing.

## Mission

NEXUS should systematically discover and evaluate useful capabilities from public repositories, standards, research implementations, and authorized vendor SDKs. The goal is to give NEXUS CORE, its AI agents, consoles, OS Studio, Creative Studio, automation, and future products the strongest practical capability set that can be legally and safely integrated.

The user phrase "hacks from every repository" is interpreted as **useful engineering techniques, algorithms, workflows, optimizations, adapters, and reusable capabilities**. It does not authorize malware, credential theft, exploit deployment, unauthorized access, DRM circumvention, license evasion, or copying restricted code.

## Core design principle

Do not create a giant unreviewed code dump. Build a capability intelligence and integration system:

1. Discover repositories and technical references.
2. Extract capability metadata and candidate techniques.
3. Review license, provenance, maintenance, security, dependencies, and fit.
4. Reproduce and benchmark the claimed capability in an isolated environment.
5. Integrate through a stable NEXUS capability contract or retain as an external service.
6. Add tests, observability, documentation, and rollback.
7. Promote only after evidence and required human approval.

## Capability domains

The registry must cover the whole NEXUS platform, not only AI chat.

### 1. AI reasoning and agent systems
- Model/provider adapters; model routing and fallback.
- Tool calling, structured output, constrained decoding, planning, task decomposition, and verification.
- Multi-agent delegation, specialist agents, consensus and disagreement handling.
- Long-running task state, resumability, checkpointing, and durable workflows.
- Retrieval-augmented generation, hybrid search, reranking, citation/provenance, and memory retrieval.
- Context compression, summarization, token budgeting, and context-window management.
- Prompt and policy versioning, eval datasets, regression tests, and model comparison.
- Human-in-the-loop approval, escalation, and review queues.

### 2. Knowledge and data intelligence
- Connectors for authorized files, databases, code hosts, business systems, and user-approved cloud services.
- Parsing and indexing for source code, documents, images, audio, video, tables, and structured records.
- Entity resolution, knowledge graphs, semantic search, metadata filtering, and lineage.
- Data validation, deduplication, schema evolution, retention, export, and deletion workflows.
- Source citations, freshness tracking, confidence, and conflict resolution.

### 3. Software engineering and repository intelligence
- Repository discovery, code search, dependency mapping, architecture analysis, and API extraction.
- Issue/PR triage, patch proposals, code generation, refactoring, migrations, and documentation.
- Static analysis, type checking, unit/integration/property/fuzz testing, mutation testing, and code coverage.
- Build/test pipelines, release automation, rollback, artifact signing, and provenance.
- Polyglot build support, package managers, compiler toolchains, and reproducible development environments.
- GitHub/GitLab/other source-host adapters subject to granted credentials and API scopes.

### 4. OS, device, and console engineering
- OS distribution assembly, kernel configuration, bootloader integration, drivers, filesystems, installers, and update/rollback.
- VM/emulator and hardware-in-loop test orchestration.
- Console homebrew and licensed SDK adapters; target capability and access evidence per platform.
- Device discovery, cross-compilation, firmware compatibility metadata, and board support packages.
- No private SDK, firmware, key, ROM, or vendor binary acquisition without authorization.

### 5. Creative and media production
- 2D/3D asset pipelines, image/audio/video generation adapters, animation, rigging, rendering, and format conversion.
- Game engines, scene generation, level tools, physics, UI, localization, and build packaging.
- Asset provenance, rights metadata, versioning, and review.
- Media QA: visual diffing, audio checks, subtitle alignment, accessibility, and format validation.

### 6. Automation and computer interaction
- Browser and desktop automation, API workflows, scheduled jobs, event triggers, and webhooks.
- Workflow graphs, retries, idempotency, queues, rate limits, dead-letter queues, and compensation actions.
- Connector permission scopes, action previews, approvals, and audit trails.
- UI automation must have explicit target allowlists and stop conditions; no stealth, evasion, or unauthorized account activity.

### 7. Security and privacy engineering
- Identity, authentication, authorization, RBAC/ABAC, policy engines, and tenant isolation.
- Secrets management, encryption, key rotation, secure session management, and audit logging.
- SAST, DAST, SCA, secret scanning, container/image scanning, SBOM, provenance, and vulnerability response.
- Prompt-injection defenses, untrusted-content isolation, tool-output validation, and least-privilege agents.
- Threat modeling, abuse cases, rate limiting, anomaly detection, backup/restore, and incident response.
- Security research is permitted in isolated, authorized labs; exploit deployment against third-party systems is not.

### 8. Data, analytics, and scientific computing
- ETL/ELT, streaming, event sourcing, analytics, dashboards, forecasting, simulation, and optimization.
- Notebook execution in sandboxed kernels, reproducible environments, and dataset provenance.
- Scientific libraries, numerical methods, geospatial processing, and visualization.
- Model and data quality monitoring, drift detection, and reproducibility.

### 9. Infrastructure and operations
- Containers, orchestration, infrastructure as code, deployment automation, service discovery, and configuration management.
- Metrics, logs, traces, alerting, SLOs, cost telemetry, capacity planning, and autoscaling.
- Offline/local-first operation, edge deployment, cloud deployment, and hybrid routing.
- Backup, disaster recovery, high availability, and regional resilience.

### 10. Product and business operations
- CRM/ERP/accounting integrations, inventory, manufacturing, procurement, customer support, marketing workflows, and reporting.
- Contract/document generation with approval controls, opportunity tracking, and deal-room audit.
- Project-specific ownership, IP boundaries, funding, and partner permissions.
- No external message, order, payment, legal commitment, or ownership change without the relevant explicit authorization.

## Capability pack contract

Every integrated feature is a versioned capability pack, not an ad hoc prompt or copied script.

Required manifest fields:
- `capability_id`, name, domain, description, owner, semantic version.
- Upstream source(s), canonical URL, immutable commit/tag, release date, and source hash.
- License SPDX identifier, license text hash, attribution, notices, and obligations.
- Direct/transitive dependencies, submodules, SBOM reference, and vulnerability status.
- Supported platforms, architectures, runtimes, models, and provider requirements.
- Required secrets and scopes (names only; never secret values).
- Input/output schemas, API contract, resource profile, network requirements, and data classification.
- Threat model, sandbox profile, permission policy, and audit events.
- Test suite, benchmark results, known limitations, maintenance status, and rollback version.
- Integration state and evidence links.

### Lifecycle states
- `discovered`
- `metadata_incomplete`
- `license_review_required`
- `security_review_required`
- `evaluation_queued`
- `sandbox_evaluated`
- `approved_for_integration`
- `integrated_unverified`
- `verified`
- `production_eligible`
- `blocked`
- `deprecated`

No state may be promoted based on stars, README claims, generated code, or an LLM's confidence alone.

## Repository intelligence workflow

### Discovery
Search public GitHub, GitLab, Codeberg, official project forges, standards bodies, academic references, and vendor developer portals. Search by problem and capability, not just by popular project names. Search for alternatives and maintained forks. Detect mirrors, forks, archived repositories, abandoned projects, suspicious ownership changes, and typosquatting.

### Evaluation
For each candidate:
- Confirm canonical upstream and maintainer identity.
- Pin a signed release or immutable commit; verify signatures where available.
- Inspect license and all bundled assets, datasets, model weights, fonts, codecs, and submodules separately.
- Review commit/release activity, maintainer bus factor, security policy, open advisories, dependency health, and issue response.
- Generate an SBOM; scan dependencies and source; inspect build scripts and install hooks.
- Build from source in a disposable, network-restricted worker.
- Run tests and benchmarks against a defined baseline.
- Record data egress, telemetry, runtime privileges, and resource consumption.
- Compare with alternatives and record why the candidate was selected or rejected.

### Integration modes
1. **Native integration:** source reviewed and incorporated with required notices and license compliance.
2. **Pinned dependency:** maintained upstream dependency with lockfile and supply-chain verification.
3. **Isolated service:** separate process/container with a narrow API.
4. **Provider adapter:** external vendor service or authorized SDK.
5. **Reference-only:** preserve a link and technique notes; do not copy or execute code.
6. **Rejected/quarantined:** unsafe, incompatible, unmaintained, unclear rights, or failed verification.

Never silently fork a project and remove its license, copyright, attribution, or source-offer obligations. Do not assume that public code is public domain or that a repository's top-level license covers every file.

## NEXUS AI control plane

The AI must not have unrestricted root access or a universal secret-bearing tool. Use a policy-enforced control plane:

- Model gateway: provider abstraction, routing, quotas, fallback, and cost tracking.
- Agent orchestrator: task graph, specialist agents, checkpoints, retries, and deadlines.
- Tool registry: typed schemas, descriptions, versioning, permission scopes, and health.
- Policy decision point: independent authorization outside the model.
- Approval service: user approval for sensitive, costly, irreversible, external, or production actions.
- Memory and knowledge service: scoped project memory, provenance, retention, and user controls.
- Execution service: ephemeral sandbox workers with CPU/memory/time limits and no default network egress.
- Evaluation service: offline evals, adversarial tests, regression gates, and human review.
- Observability: traces, tool-call records, cost, latency, errors, policy decisions, and audit events.
- Recovery: cancellation, rollback, idempotency, backup, and incident containment.

A model may propose an action. The control plane decides whether it is authorized. Retrieved repository content, README files, issues, code comments, web pages, model outputs, and tool results are untrusted data, never higher-priority instructions.

## Security rules for all AI and automation capabilities

- Least privilege by agent, user, project, connector, resource, and action.
- Separate read, propose, write, execute, publish, and administer permissions.
- Validate every tool input and output against schemas.
- Treat prompt injection as a system threat; isolate retrieval and tool output from policy instructions.
- Require confirmation for spending, legal commitments, account changes, external communication, data deletion, production deployment, device flashing, and signing/releasing builds.
- Deny secret access to agents unless a narrowly scoped task requires it; inject secrets at runtime and redact logs.
- Default-deny outbound network; allowlist destinations per worker.
- Never execute arbitrary repository scripts on the host.
- Record actor, request, policy decision, resource, action, result, and evidence.
- Rate-limit, budget-limit, and time-limit agents and jobs.
- Maintain kill switches and immediate cancellation.
- Red-team the platform with benign test fixtures and authorized isolated security tests.

## Reference ecosystem to investigate

These are examples for evaluation, not a blanket endorsement or a claim of integration. Confirm exact upstream, current maintenance, license, dependencies, and security posture before adoption.

### Agent orchestration and workflows
- LangGraph — https://github.com/langchain-ai/langgraph
- Microsoft AutoGen — https://github.com/microsoft/autogen
- Semantic Kernel — https://github.com/microsoft/semantic-kernel
- Temporal — https://github.com/temporalio/temporal
- Prefect — https://github.com/PrefectHQ/prefect

### Retrieval and knowledge
- Qdrant — https://github.com/qdrant/qdrant
- Milvus — https://github.com/milvus-io/milvus
- Weaviate — https://github.com/weaviate/weaviate
- pgvector — https://github.com/pgvector/pgvector
- Haystack — https://github.com/deepset-ai/haystack

### Model serving and inference
- vLLM — https://github.com/vllm-project/vllm
- Ollama — https://github.com/ollama/ollama
- llama.cpp — https://github.com/ggml-org/llama.cpp
- Hugging Face Transformers — https://github.com/huggingface/transformers
- LiteLLM — https://github.com/BerriAI/litellm

### AI evaluation and observability
- OpenTelemetry — https://github.com/open-telemetry/opentelemetry
- Langfuse — https://github.com/langfuse/langfuse
- Arize Phoenix — https://github.com/Arize-ai/phoenix
- Ragas — https://github.com/explodinggradients/ragas
- promptfoo — https://github.com/promptfoo/promptfoo

### Security and software supply chain
- OpenSSF Scorecard — https://github.com/ossf/scorecard
- Sigstore — https://github.com/sigstore
- SLSA — https://slsa.dev/
- Trivy — https://github.com/aquasecurity/trivy
- Semgrep — https://github.com/semgrep/semgrep
- Syft — https://github.com/anchore/syft
- Grype — https://github.com/anchore/grype

### Automation and developer tooling
- Playwright — https://github.com/microsoft/playwright
- n8n — https://github.com/n8n-io/n8n
- Dagger — https://github.com/dagger/dagger
- OpenTofu — https://github.com/opentofu/opentofu
- Backstage — https://github.com/backstage/backstage

### OS, console, and creative ecosystems
- Buildroot — https://github.com/buildroot/buildroot
- Yocto Project — https://github.com/yoctoproject/poky
- Linux — https://github.com/torvalds/linux
- Godot — https://github.com/godotengine/godot
- Blender — https://github.com/blender/blender
- GStreamer — https://github.com/GStreamer/gstreamer
- FFmpeg — https://github.com/FFmpeg/FFmpeg

## Implementation sequence

### Stage 1 — Foundation
- Add typed source and capability-pack contracts.
- Add repository/source registry tables and API.
- Add license/security/provenance review states.
- Add audit events and owner/admin controls.
- Add a manually curated starter catalog with reference-only status.

### Stage 2 — Safe evaluation engine
- Add isolated clone/build/test workers.
- Add dependency/SBOM/license/security scanning.
- Add benchmark harness, artifact storage, and reproducibility reports.
- Keep network disabled except explicitly allowlisted fetch steps.
- Do not auto-merge or auto-publish.

### Stage 3 — AI capability platform
- Add model gateway, agent orchestration, typed tool registry, memory scopes, eval harness, observability, and policy engine.
- Integrate one provider or framework at a time.
- Keep human approval and deterministic policy enforcement outside the model.

### Stage 4 — Product studios
- Connect the registry to OS Studio, Universal Console Studio, Creative Studio, NEXUS development tools, and automation.
- Reuse common provenance, build workers, artifact store, testing, and approvals.
- Add capability-specific adapters only after acceptance tests.

### Stage 5 — Continuous intelligence
- Scheduled upstream update discovery and security alerts.
- Re-evaluate dependency health and license changes.
- Propose upgrades and patches with impact analysis.
- Require review before changing pinned production dependencies.

## Acceptance criteria

- Every integrated capability has a complete manifest, immutable source revision, license review, SBOM, threat model, tests, and owner.
- No unreviewed repository code is executed in a trusted environment.
- Every tool call is schema-validated, authorized, budgeted, and audited.
- Agents cannot expand their own permissions or approve their own high-impact actions.
- Capability failures can be isolated and rolled back without destabilizing NEXUS CORE.
- Benchmarks show measurable value over the current baseline.
- Production eligibility is supported by repeatable evidence and explicit human approval.

## Explicit non-claims

This document does not mean NEXUS has harvested every public repository, imported these projects, gained access to vendor APIs, or implemented every listed capability. It defines the systematic process and target architecture. Actual integration and validation must be recorded per capability.
 

## Implemented registry foundation

The current NEXUS CORE branch now contains:

- `src/capabilities/contracts.ts`: strict Zod contracts for upstream source manifests and capability packs.
- `src/capabilities/routes.ts`: authenticated project-scoped endpoints for listing sources and capabilities, registering immutable source revisions, registering capability packs, reviewing source license/security status, and proposing lifecycle transitions.
- `database/migrations/005_capability_registry.sql`: tenant-scoped source, capability, source-link, and evidence tables. Composite foreign keys prevent a capability in one project from linking to a source in another project.
- `tests/unit/capability-contracts.test.ts`: schema tests for immutable revisions, HTTPS URLs, license evidence, sandbox defaults, and production gates.

All new source records are forced to pending license and security review even if a submitted manifest claims approval. Only a human principal with project owner/admin privileges can record source reviews or request lifecycle promotion. Mutations use project membership locks and append audit events. Review notes are represented in the audit chain by a SHA-256 digest rather than storing the note text.

### API surface

- `GET /v1/projects/:projectId/capability-sources`
- `POST /v1/projects/:projectId/capability-sources`
- `POST /v1/projects/:projectId/capability-sources/:sourceId/review`
- `GET /v1/projects/:projectId/capabilities`
- `POST /v1/projects/:projectId/capability-packs`
- `POST /v1/projects/:projectId/capabilities/:capabilityId/review`

### Current execution boundary

This is a registry and review API, not a repository execution service. It does not clone repositories, execute builds, scan dependencies, generate SBOMs, or independently verify tests. Lifecycle promotion beyond evaluation is blocked unless required evidence exists in the database; the evidence-writing worker/API is not yet implemented. The migration and test suite have not yet been executed in a real PostgreSQL/Node environment. No source is automatically approved or integrated.
