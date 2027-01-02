# NEXUS CORE 3.5.8 — Owner Identity and OIDC Contract

**Status:** Implementation contract; no identity provider is configured and no authentication server is implemented.

## Security objectives

- Establish a cryptographically verified owner identity before constructing an authorization actor.
- Reject unsigned, malformed, expired, not-yet-valid, wrong-issuer, wrong-audience, and wrong-token-type credentials.
- Keep human and agent identities distinct. A client-supplied `kind`, role, permission list, or project membership is never authoritative.
- Support owner session revocation and secure recovery.
- Require phishing-resistant WebAuthn/passkeys for owner step-up authentication before restricted approvals.

## OIDC validation contract

The API must use a vetted OIDC/JWT library and a pinned, configured issuer. It must:

1. Validate the JWT signature against the issuer's trusted JWKS; support key rotation and reject unknown key IDs until refreshed safely.
2. Require exact configured `iss` and API `aud` matches.
3. Validate `exp`, `nbf`, and `iat` with a small documented clock-skew allowance.
4. Enforce the expected token type and permitted signing algorithms; reject `none` and algorithm confusion.
5. Validate `sub` and map it to a server-maintained identity record.
6. Never accept project membership, role, permission, owner status, or agent/human classification from untrusted request JSON.
7. Use short-lived access tokens. Refresh-token rotation and revocation must be handled by the identity provider/session layer, not improvised in the policy module.

## Identity model

The authenticated request context is created only by trusted middleware after token verification. It should contain a stable internal identity ID, external issuer/subject pair, identity type from server records, authentication time, session ID, and assurance/authenticator metadata. Authorization then loads active project memberships and grants from the database.

An identity is not an owner merely because it has a display name, email address, token claim, or client-provided flag. Owner designation is a separately provisioned, audited server-side grant.

## Owner approval step-up

Before approving a sensitive action, require:
- active authenticated owner session;
- recent step-up authentication using enrolled WebAuthn/passkey or an approved equivalent phishing-resistant authenticator;
- server-side owner authorization for the specific project and action class;
- display of the immutable action summary and digest;
- explicit approve or reject decision;
- expiry and single-use enforcement.

The approval service must re-check the stored action digest, owner status, policy version, and expiry at execution time. A decision does not authorize a modified payload.

## Session and recovery controls

- Secure, HttpOnly, SameSite cookies for browser sessions where applicable.
- CSRF protection for cookie-authenticated state changes.
- Session rotation after authentication and privilege changes.
- Server-side revocation on logout, credential compromise, and owner-directed termination.
- Rate limits and abuse monitoring for authentication, recovery, and WebAuthn challenges.
- Recovery must not silently bypass step-up requirements or grant owner permissions.
- Do not store bearer tokens in localStorage.
- Native desktop/mobile clients must use platform secure storage and Authorization Code with PKCE; no embedded client secret.

## Required configuration (TBD — verification required)

- OIDC issuer and discovery URL.
- API audience/client registration.
- Trusted JWKS source and rotation behavior.
- Redirect URI allowlist for web, desktop, and Android.
- WebAuthn RP ID, allowed origins, attestation policy, and recovery procedure.
- Session lifetime, step-up freshness window, revocation propagation target.
- Data retention and identity-provider contractual/security review.

## Acceptance tests

- Invalid signature, issuer, audience, token type, algorithm, expiry, and not-before claims are rejected.
- Unknown `kid` triggers safe JWKS refresh and fails closed if unresolved.
- Client-supplied role, project membership, owner, or human/agent fields cannot elevate identity.
- Revoked sessions cannot call protected endpoints.
- Cross-project membership is loaded from persistent server records and is enforced on every request.
- Sensitive approval fails without recent phishing-resistant step-up.
- Recovery and session revocation are tested against replay and race conditions.

## Explicit non-goals

This document does not select a vendor, create credentials, register an application, configure a production tenant, or claim authentication is implemented.
