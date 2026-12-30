# NEXUS 100-Helper Workforce and Continuous Task Orchestration

## Product objective

NEXUS provides a ranked catalogue of 100 specialist helpers coordinated by one orchestration layer. A user can describe a task in natural language; NEXUS translates it into requirements, routes it to relevant helpers, sequences work, tracks artifacts and evidence, validates acceptance criteria, and continues through safe next steps until completion or a clearly identified stop condition.

Helpers are logical roles, not 100 independent paid model subscriptions or 100 always-running agents. The runtime may invoke one or more configured AI models and deterministic tools behind these roles. Model/provider availability and credentials are configured separately.

## Ranked workforce

The canonical ordered catalogue lives in `src/agents/catalog.ts`. Ranks are routing precedence and stable catalogue order, not a claim that rank 1 is universally more capable than rank 100. Helpers have domains and activation modes. Core planning, continuity, project coordination, documentation, quality, and final audit roles are automatically eligible. Specialist roles are selected from task intent and explicit user scope.

The 100 roles span:
- orchestration, intake, requirements, decomposition, priority, continuity, project/program management;
- research, repository discovery, standards, fact checking, data curation, recommendations;
- product, market, business, finance, procurement, contracts, IP, compliance;
- UX, design, accessibility, documentation, localization, user support;
- frontend, backend, mobile, desktop, APIs, databases, platform, DevOps, cloud, local compute;
- testing, code review, performance, reliability, incident response, releases and migrations;
- security, threat modeling, privacy, identity, secrets, supply-chain assurance;
- AI architecture, agent runtime, prompts, tools, model evaluation, knowledge and memory;
- games, graphics, 3D, audio, video, TV, radio, media rights and casting;
- astronomy, astrophysics, orbital mechanics, heliophysics, planetary science, radio astronomy, scientific computing, simulation and geospatial;
- VPN/network, OS, console, robotics, embedded systems, education and final delivery.

## User-input workflow

1. **Intake:** preserve the original request, identify user intent, constraints, project context, desired output, and unknown facts.
2. **Requirements:** produce testable acceptance criteria and explicitly label assumptions.
3. **Classification:** assign domains, priority, risk, approval classes, data sensitivity, and cost envelope.
4. **Routing:** select only relevant helpers; apply domain filters, exclusions, and project permissions.
5. **Planning:** create dependency-aware steps with stable helper IDs and explicit deliverables.
6. **Execution:** call only registered tools/providers with scoped credentials and bounded resources.
7. **Checkpoint:** persist task state, decisions, evidence, artifacts, budgets, and continuation cursor.
8. **Verification:** run tests, source checks, security checks, and acceptance criteria appropriate to the task.
9. **Auto-continue:** if enabled, schedule the next safe step while criteria remain unmet and budget remains.
10. **Completion:** stop only when acceptance criteria are met and final audit is complete, or report a blocker/approval request/limit with a precise resume point.

## Auto-continue semantics

Auto-continue means a resumable task state machine, not an infinite loop and not permission to take every possible action. Every run has:
- max steps and wall-clock duration;
- per-model/provider token and cost limits;
- retry limits and backoff;
- concurrency limits;
- checkpoint and idempotency keys;
- cancellation and pause controls;
- explicit acceptance criteria;
- tool allowlists and data/network policy;
- observable progress and an audit trail.

The current pure decision engine in `src/agents/orchestrator.ts` continues only when auto-continue is enabled, the task is nonterminal, no approval is required, no blockers remain, budgets remain, and a next step exists. It stops for completed/cancelled tasks, human approval, blockers, budget exhaustion, disabled auto-continue, or no safe next step.

## Mandatory human approval gates

Automatic execution must pause for:
- spending, purchases, subscriptions, or financial transfers;
- legal commitments, contracts, or acceptance of binding terms;
- ownership, equity, or IP assignment/licensing changes;
- production deployment, publication, or external release;
- destructive actions, deletion, or irreversible migrations;
- security-sensitive changes or external security testing;
- sending external communications or submitting forms;
- device/hardware control, firmware flashing, radio transmission, or satellite uplink;
- access to sensitive personal data or any action outside the user's authorized scope.

A user may explicitly authorize a bounded class of reversible low-risk actions, but the system cannot infer approval from silence. Policy and permission checks run again at execution time; prompt text cannot override them.

## Recommendation behavior

The recommendation helper is routed when the user asks for recommendations, options, comparisons, or a best choice. Recommendations must show criteria, trade-offs, evidence, uncertainty, and costs. The system does not inject unsolicited recommendations into every task.

## Continuity and completion quality

Every task checkpoint stores:
- user request and normalized objective;
- project and branch references where relevant;
- selected helpers and reasons for routing;
- ordered steps, statuses, dependencies, retries and timestamps;
- decisions, assumptions, open questions and user approvals;
- artifact references, source citations, commit hashes, test results and provenance;
- current budgets, blockers and exact resume step.

A final delivery auditor checks every acceptance criterion. If any criterion cannot be verified, the task must be labeled partially complete rather than flawless or complete.

## Current implementation status

Implemented in this branch:
- exactly 100 ranked helper definitions with stable IDs and domains;
- Zod task request, step, and continuation decision contracts;
- keyword/domain helper routing with exclusions and domain filters;
- approval classification for common high-impact actions;
- bounded auto-continuation decision function;
- unit tests for count, uniqueness, routing, recommendations, approvals, and stop conditions.

Not yet implemented:
- persistent task/step/checkpoint database tables;
- worker queue and resumable execution daemon;
- live model/provider routing and multi-helper execution;
- per-user cost accounting, token budgets, concurrency controls and cancellation endpoint;
- artifact/evidence store and user-facing task dashboard;
- authorization policy service integrated with all existing tools;
- end-to-end integration tests and CI verification.

The helper catalogue does not mean 100 autonomous agents are already running. It defines the workforce and routing contract that the execution runtime will use.
