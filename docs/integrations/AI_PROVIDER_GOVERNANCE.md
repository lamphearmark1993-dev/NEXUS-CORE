# NEXUS AI Provider Governance

**Status:** Policy baseline and initial adapter interface. Runtime routing and approvals remain in development.

## Provider roles

NEXUS is provider-neutral. ChatGPT and Google Gemini are intended as collaborating AI systems, not as mutually trusted authorities.

- **NEXUS CORE** owns project records, permissions, approval state, and audit evidence.
- **ChatGPT** may act as an analysis and engineering collaborator through explicitly authorized interfaces.
- **Gemini** may act as a second analysis, research, and coding collaborator through an explicitly configured API adapter.
- **Other providers** may be added behind the same provider-neutral interface after security and data-policy review.

No provider is the system of record. Provider output is untrusted until validated and accepted into NEXUS records.

## Data flow

1. An authenticated user selects a project and task.
2. NEXUS checks project membership and the user's permission to use the selected provider.
3. NEXUS identifies the minimum context required for the request.
4. If project policy requires it, the user explicitly approves sending that context to the external provider.
5. NEXUS records provider, model, project, request metadata, and result provenance without recording credentials or unnecessary sensitive content.
6. The response is treated as a proposal; it cannot directly approve or execute restricted actions.

## Prohibited autonomous actions

AI providers cannot independently:
- Approve their own requests.
- Change project ownership or intellectual-property rights.
- Accept contracts or create legal/financial commitments.
- Spend funds or initiate purchases.
- Send external messages that create commitments.
- Place production orders.
- Modify production security controls or deploy to production.

## Gemini adapter

The Gemini adapter uses the official Google Gen AI JavaScript SDK and the Interactions API, with a server-only `GEMINI_API_KEY` and an explicitly selected `GEMINI_MODEL`. The model identifier must be verified against Google's current model catalog, availability, quotas, pricing, and data-use terms before activation.

## Provider onboarding requirements

- Verify current API terms, privacy/data-use settings, retention, region, and pricing.
- Store credentials in a secret manager; rotate and revoke them through a documented process.
- Apply per-project allowlists, quotas, timeouts, and rate limits.
- Keep provider credentials out of prompts, logs, client applications, and audit payloads.
- Add integration tests using non-sensitive test data.
- Record model/version, timestamp, request ID, and provenance for each accepted output.
- Require human approval for sensitive data sharing and consequential external actions.
