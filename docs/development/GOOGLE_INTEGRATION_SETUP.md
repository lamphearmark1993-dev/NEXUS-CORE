# Google Integration Setup

This guide prepares Google integrations without assuming that account access has already been granted.

## Gemini Developer API

1. Sign in to Google AI Studio using the intended Google account.
2. Create an API key in the appropriate Google AI Studio project.
3. Store it in a server-side secret manager as `GEMINI_API_KEY`.
4. Set `GEMINI_MODEL` to a currently available model after checking the official model list.
5. Deploy the secret only to a controlled development environment.
6. Call the provider adapter from a test harness with non-sensitive test content.
7. Verify quotas, costs, data handling, error behavior, and key revocation before enabling project use.

Do not place a key in Android, web, or desktop client code. Do not paste the key into GitHub issues or public commits.

## Google Drive

1. Create or select a Google Cloud project.
2. Enable Google Drive API.
3. Configure the OAuth consent screen and permitted test users.
4. Create an OAuth client for the NEXUS backend.
5. Configure exact redirect URI values.
6. Set `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, and `GOOGLE_OAUTH_REDIRECT_URI` in a secret manager.
7. Use the least-privilege `drive.file` scope and an explicit file picker/selection flow.
8. Complete a security-reviewed OAuth callback and encrypted token store before use.
9. Test file listing, reading, permission boundaries, disconnect, and token revocation.

The current code contains a client factory and a Drive listing adapter, but not a complete OAuth callback, PKCE/state persistence, encrypted token storage, or user-facing consent flow. Do not treat the adapter as a live connection.

## Google Docs and Sheets

Read-only adapter methods now exist for retrieving a selected Google Doc's document structure and a selected Google Sheet's metadata and A1 range values. They use the same per-file `drive.file` scope. They are not connected until the user completes OAuth authorization and the token lifecycle is securely implemented. Write operations are intentionally not included.

## Verification

A connection is complete only when:
- The user has completed Google's consent screen.
- The server has securely stored authorized tokens.
- A least-privilege test succeeds against a user-selected test file.
- Revocation and disconnect are verified.
- NEXUS records the connection status and granted scopes.
- Automated tests verify project isolation and no credential leakage.
