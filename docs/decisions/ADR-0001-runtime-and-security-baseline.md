# ADR-0001: Runtime and Security Baseline

- **Status:** Proposed baseline
- **Date:** 2026-12-31

## Decision

Use Node.js 26 Active LTS as the target server runtime for the first API implementation. Use Node's built-in test runner for deterministic unit tests. Require server-side project-scoped authorization and default-deny behavior. Treat OIDC federation with phishing-resistant WebAuthn/passkey support as the preferred owner authentication direction; the identity provider and deployment configuration remain undecided.

Use OWASP ASVS 5.0.0 as the application-security verification baseline. Align authentication and authenticator policy review with NIST SP 800-63B-4.

## Rationale and evidence

As of 2026-12-31, the Node.js release schedule identifies 26.x as Active LTS, with LTS beginning 2026-10-28 and planned end-of-life 2029-04-30. Node.js 27 is Alpha and is not the production target. NIST SP 800-63B-4 was published July 2025. OWASP lists ASVS 5.0.0 as the stable release published May 30, 2025.

## Consequences

- Node 26 must be installed in CI and deployment; the current local test evidence was run on Node 22.16.0 and is not runtime parity evidence.
- Owner identity is not implemented by the policy prototype. No password-based owner login should be added as a shortcut.
- JWT issuer, audience, JWKS, token lifetime, session revocation, recovery, and WebAuthn enrollment policies require explicit implementation and tests.
- ASVS 5.0.0 is a verification baseline, not a certification claim.

## Sources

- Node.js release schedule: https://github.com/nodejs/Release
- Node.js releases: https://nodejs.org/en/about/previous-releases
- NIST SP 800-63B-4: https://csrc.nist.gov/pubs/sp/800/63/B/4/final
- OWASP ASVS: https://asvs.owasp.org/
