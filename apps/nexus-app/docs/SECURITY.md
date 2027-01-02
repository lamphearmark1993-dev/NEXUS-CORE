# Security baseline

This starter intentionally binds to `127.0.0.1` by default.

Before any network exposure:
1. Implement authentication using a maintained identity provider.
2. Enforce least-privilege role-based authorization per project.
3. Store secrets in environment-specific secret storage; never commit them.
4. Validate all input and encode all output.
5. Add rate limits, security headers, CSRF protection for cookie-based sessions,
   structured audit events, dependency scanning and backups.
6. Review data retention, privacy and project/IP separation requirements.
7. Complete threat modeling and security testing before production use.

Do not put API keys, student account credentials, private business documents,
or sensitive personal information into this starter repository.
