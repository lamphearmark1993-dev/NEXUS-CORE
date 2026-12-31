# Owner Identity and Authentication Contract

**Version:** 3.5.6  
**Status:** Implementation specification; no identity provider is connected and no login flow is implemented.

## Objective

Establish a single, strongly authenticated owner identity that can act across NEXUS projects while preserving project-level authorization. Authentication proves who the subject is; it does not itself grant project permissions.

## Proposed protocol

- OpenID Connect Authorization Code flow with PKCE for interactive web, desktop, and mobile clients.
- Validate token signature against the configured issuer's trusted JWKS.
- Validate exact issuer, audience, authorized party where applicable, expiry, not-before, issued-at, nonce, and required subject claims.
- Use short-lived access tokens. Define refresh-token rotation, revocation, and replay detection before production.
- Prefer phishing-resistant WebAuthn/passkeys for owner authentication and step-up confirmation for sensitive approvals.
- Require secure platform credential storage on desktop and Android; do not store bearer tokens in ordinary preferences or logs.
- Require HTTPS. Production cookies, if used, must be Secure, HttpOnly, and an appropriate SameSite policy.

## Identity mapping

The external OIDC `sub` is the stable external identity key. Map it to an internal immutable subject identifier. Do not use email address as the primary key. Email changes must not silently create a new owner or transfer ownership.

## Owner bootstrap

Owner bootstrap must be an explicit, auditable administrative operation. No default password, hardcoded owner identity, shared secret, or public self-registration may grant owner privileges. Initial owner mapping and recovery procedures remain a deployment decision requiring owner review.

## Session lifecycle

- Record session creation, refresh, revocation, and security-relevant changes.
- Support global owner session revocation.
- Re-check authorization on every protected server request.
- Revoke sessions after credential recovery or suspected compromise.
- Define idle and absolute timeouts based on risk and client capabilities.
- Sensitive approval must require a fresh, step-up authenticated human session.

## Required environment configuration (names illustrative)

`OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_AUDIENCE`, and trusted redirect URIs must be supplied by the deployment environment. Client secrets, if required by a confidential server component, must come from a secret manager. Never commit them to this repository.

## Acceptance tests

1. Reject unsigned, incorrectly signed, wrong-issuer, wrong-audience, expired, not-yet-valid, and malformed tokens.
2. Reject nonce mismatch and invalid authorization-code/PKCE exchange.
3. Reject tokens with missing subject.
4. Ensure email changes do not alter internal subject identity.
5. Ensure revoked sessions are rejected across all clients.
6. Ensure authentication alone does not grant project access.
7. Ensure an agent identity cannot satisfy a human step-up approval.
8. Ensure tokens and authorization codes never appear in logs, errors, analytics, or audit payloads.

## Provider decision gate

Choose the identity provider only after reviewing account recovery, passkey support, exportability, service availability, data location, pricing, and owner lockout recovery. Do not hardwire provider-specific assumptions into domain authorization.
