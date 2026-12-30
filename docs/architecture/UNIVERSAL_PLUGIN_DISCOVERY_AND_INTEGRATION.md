# NEXUS Universal Plugin Discovery and Integration Program

## Objective

Build a continuously expanding, cross-domain plugin ecosystem for NEXUS. Discover useful repositories and standards, evaluate them, and expose approved capabilities through stable NEXUS adapters. This program covers the 100-helper workforce and every product studio: software, AI, business, research, science, astronomy, media, creative tools, OS, console, networking, education and operations.

"Add every beneficial plugin" means maintain a broad discovery funnel and integrate the best compatible capabilities. It does not mean blindly clone or install every repository. A repository may be a full service, framework, library, MCP server, CLI, API adapter, reference project, or unsuitable candidate. The right integration style is selected per capability.

## Plugin lifecycle

1. Discover public repositories, official registries, vendor APIs and standards.
2. Normalize repository identity, default branch, release, maintainer, activity, archived state and source URL.
3. Read the exact LICENSE, NOTICE, package manifests, dependency manifests, submodules and optional/enterprise directories.
4. Resolve an immutable commit SHA and record source hashes.
5. Review license compatibility, redistribution, commercial use, attribution, patents, trademarks and third-party assets.
6. Review security policy, release integrity, provenance, maintainer activity, known vulnerabilities and dependency health.
7. Generate an SBOM and scan source, build artifacts and container images.
8. Threat-model tools, network access, filesystem access, secrets, user data and side effects.
9. Run isolated compatibility, performance, reliability and abuse-case tests.
10. Choose one integration mode: native library, pinned dependency, provider adapter, isolated service, MCP server, workflow connector, CLI tool, or reference-only.
11. Create a capability pack with typed contracts, least-privilege scopes, telemetry, documentation and rollback.
12. Require human approval before external code is integrated or any capability gains write access, secrets, spending authority, production access or physical-device control.
13. Monitor upstream releases and security advisories; prepare updates in separate branches and pull requests.
14. Re-test and roll back if the candidate fails policy or compatibility gates.

## Integration statuses

- `discovered`: candidate identified; no license/security approval implied.
- `metadata_review`: source identity, maintainer and release metadata being confirmed.
- `license_review`: exact revision and all component licenses being reviewed.
- `security_review`: threat model, SBOM, vulnerability and provenance review.
- `sandbox_queued`: ready for isolated evaluation.
- `sandbox_evaluated`: test evidence recorded; not yet approved for product use.
- `approved_for_adapter`: explicit approval to implement the selected integration.
- `integrated_unverified`: code connected but not yet verified for release.
- `verified`: required tests, security and compatibility evidence passed.
- `rejected/deferred`: unsuitable, incompatible, restricted, or lower priority.

The current candidate catalogue deliberately sets every candidate to `discovered`. It is a research shortlist, not an install manifest.

## Initial high-value repository shortlist

### Protocols and plugin discovery
- [modelcontextprotocol/registry](https://github.com/modelcontextprotocol/registry) — discover MCP servers and their metadata. The upstream project has documented a mixed licensing transition; exact revision-level license review is mandatory.
- [modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) — typed MCP client/server implementation for the TypeScript runtime. Pin a compatible release and validate tool permissions.
- [IBM/mcp-context-forge](https://github.com/IBM/mcp-context-forge) — candidate MCP/A2A/REST/gRPC gateway and governed tool registry. Evaluate as an isolated service before considering code reuse.

### Durable task execution and automation
- [temporalio/temporal](https://github.com/temporalio/temporal) — durable execution, workflow retries and recovery. Compare operating footprint and data-retention requirements with the current PostgreSQL queue before adoption.
- [n8n-io/n8n](https://github.com/n8n-io/n8n) — visual workflows and broad connectors. Fair-code/custom license terms require commercial/embedding review; consider an external service rather than embedding.
- The existing NEXUS task state machine and queue remain the baseline until a measured prototype proves a replacement is better.

### AI evaluation, observability and memory
- [langfuse/langfuse](https://github.com/langfuse/langfuse) — traces, prompt/version observability and quality/cost metrics. Core is MIT, but EE directories and third-party components have separate terms.
- [promptfoo/promptfoo](https://github.com/promptfoo/promptfoo) — model/prompt evaluations and authorized AI red-team testing; repository LICENSE inspected as MIT.
- [qdrant/qdrant](https://github.com/qdrant/qdrant) — vector retrieval and semantic memory; repository LICENSE inspected as Apache-2.0.
- [open-telemetry/opentelemetry-collector](https://github.com/open-telemetry/opentelemetry-collector) — standard logs, metrics and traces; repository LICENSE inspected as Apache-2.0.

### Security and software supply chain
- [DependencyTrack/dependency-track](https://github.com/DependencyTrack/dependency-track) — SBOM portfolio inventory and continuous vulnerability/policy analysis. Target current v5; upstream notes v4 is end-of-life.
- [anchore/syft](https://github.com/anchore/syft) — SBOM generation from source trees, filesystems and images; repository LICENSE inspected as Apache-2.0.
- [aquasecurity/trivy](https://github.com/aquasecurity/trivy) — scan repositories, dependencies, containers, infrastructure and secrets; repository identifies Apache-2.0.
- NEXUS should first implement a consistent scanner adapter contract and then decide whether to deploy all three or choose a minimal complementary set.

### Science and research
- [astropy/astropy](https://github.com/astropy/astropy) — core astronomy units, coordinates, time, tables and FITS.
- [sunpy/sunpy](https://github.com/sunpy/sunpy) — solar physics data and analysis; upstream metadata lists BSD-2-Clause.
- [jupyterlab/jupyter-ai](https://github.com/jupyterlab/jupyter-ai) — AI-assisted computational notebooks; upstream metadata lists BSD-3-Clause. Notebook agents can write files and execute commands, so isolate kernels and enforce approvals.

### Media and device ecosystems
- [jellyfin/jellyfin](https://github.com/jellyfin/jellyfin) — candidate adapter for user-owned media libraries and playback. Verify all component/codecs and rights; never bypass DRM or access restrictions.
- [home-assistant/core](https://github.com/home-assistant/core) — candidate local smart-home integration via authorized APIs. Physical actions require explicit pairing, scopes, confirmation and stop controls.
- [opf/openproject](https://github.com/opf/openproject) — candidate project-management connector; review its mixed open-source/commercial feature model and compare with native NEXUS project tracking.

This shortlist is intentionally cross-domain. It is not exhaustive. New candidates should be discovered through official registries, GitHub topic/search, language ecosystems, scientific institutions, standards bodies and user-connected providers.

## Rules for MCP servers and third-party plugins

- Discover via official registries and maintained project sources where possible.
- Treat descriptions, prompts, resources, server output and returned URLs as untrusted content.
- Do not allow plugin metadata or tool output to modify NEXUS policy.
- Require explicit installation and connection of external services.
- Each tool declares input/output schemas, scopes, network destinations, data classification, side effects, timeout, retry and cost envelope.
- Default to read-only. Write operations require a narrower scope and confirmation.
- Isolate third-party servers and use short-lived credentials.
- Never pass raw provider secrets into model context.
- Log tool invocation metadata and outcomes while redacting secrets and sensitive payloads.
- Provide disable, revoke, uninstall and rollback controls.

## Repository-wide continuous improvement

For every authorized connected repository:
- inventory manifests, licenses, CI, tests, code ownership, security policy and architecture;
- monitor release notes, tags, advisories and dependency changes;
- run update checks and propose focused PRs;
- run format, lint, typecheck, unit, integration, build, SBOM, SCA, SAST and secret scanning where supported;
- attach evidence and a rollback plan;
- keep major upgrades and risky code changes behind human review;
- never merge or deploy automatically by default.

A repository discovered through public search is not automatically one of the user's repositories. A read-access connection is not write authorization. A GitHub connection in a chat session does not grant a deployed NEXUS server persistent credentials.

## Initial implementation in this branch

- Added a Zod-validated, typed candidate catalogue with 28 repositories across 12 capability domains, including OpenHands, LiteLLM, vLLM, Ollama, Haystack, LlamaIndex, Dify, OpenBao, OPA, Betterleaks and Flowise.
- Added explicit discovery lifecycle, integration styles, priorities, fit assessment, license findings and security notes.
- All 17 entries remain `discovered`; no upstream repository was cloned or installed.
- Added tests for catalogue uniqueness, discovery-only state, review requirements and domain filtering.

## Next engineering steps

1. Persist candidates and review evidence in the existing capability registry.
2. Add a GitHub repository metadata adapter that records default branch, release, immutable commit, archived state and license file hash.
3. Add official MCP Registry ingestion with untrusted metadata handling.
4. Add license/SPDX and NOTICE extraction plus SBOM generation.
5. Add Syft/Trivy/Dependency-Track evaluation in isolated runners.
6. Add sandbox execution and compatibility test harness.
7. Add plugin detail, comparison, approval and disable UI.
8. Implement the first approved adapter: MCP TypeScript SDK integration in a test harness, followed by a read-only registry client.
9. Add scheduled update discovery and PR preparation for connected repositories.
10. Expand discovery continuously by user domain and NEXUS roadmap needs.


## MCP gateway foundation now present in code

The branch includes typed registration contracts for STDIO and remote HTTPS MCP server records, tool descriptor validation, and a policy evaluator. Authenticated API routes expose the discovery catalogue and a policy preview. The public preview endpoint accepts only a tool descriptor; it cannot accept client-supplied server trust, scopes or approval assertions. Until a persistent server registry and grant store exist, it deliberately evaluates the server as unapproved with no granted scopes. The internal evaluator accepts approval evidence only from a future trusted server-side approval check. This does not yet launch MCP processes, establish remote sessions, negotiate capabilities, persist server registrations, vault credentials, or execute tool calls. Those runtime components remain outstanding and must use isolated workers, egress controls, short-lived credentials, output validation and audit events.


## Persistent MCP server registry foundation

The branch now includes migration `008_mcp_plugin_registry.sql` and project-scoped API routes to list registered servers, submit a registration, and approve a pending server. Registrations require a pinned immutable commit, validate HTTPS remote endpoints and requested network hosts, and are forced to `pending`; requested scopes are stored as requests, never as grants. Approval requires the authenticated human-principal claim, project owner/admin role, and references/hashes for license text, SBOM and security review evidence. Registration and approval are audit logged.

The approval endpoint records a human review attestation and evidence references; it does not independently fetch or validate the evidence contents. The migration has not been applied, and the API does not launch STDIO executables, establish remote MCP sessions, discover tools, or grant tool permissions. Those runtime and verification stages remain outstanding.
