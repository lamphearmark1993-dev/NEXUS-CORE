# NEXUS Tor and Dark-Web Website Discovery

## Purpose

NEXUS may index and search publicly reachable Tor onion websites as a research and knowledge-discovery capability. Tor is a privacy network, not a content category; onion sites are not presumed illegal. Discovery and access are separate capabilities.

## Current implementation

- `src/tor/contracts.ts` validates v3 onion website entries.
- `src/tor/routes.ts` provides project-scoped directory search, submission, and human review.
- `database/migrations/006_tor_directory.sql` stores project-scoped entries and a PostgreSQL full-text search vector.
- `tests/unit/tor-directory-contracts.test.ts` checks v3 hostname format, rejects clearnet and v2 addresses, rejects embedded credentials and nonstandard ports, and validates search/review inputs.
- `src/server.ts` registers the Tor directory routes.

## API

- `GET /v1/projects/:projectId/tor-websites?q=privacy&category=documentation&limit=20` — searches approved entries in the project's curated directory.
- `POST /v1/projects/:projectId/tor-websites` — submits a v3 onion entry; new entries always enter `needs_review`.
- `POST /v1/projects/:projectId/tor-websites/:websiteId/review` — human project owner/admin approves, rejects, or requests further review.

The directory only returns approved entries. Submissions and reviews are audited. Project membership is locked during mutations. Review notes are represented in audit records by a SHA-256 digest.

## Security and acceptable-use boundaries

- Accept v3 onion hostnames only; reject v2 onion and clearnet URLs.
- Reject embedded usernames/passwords and nonstandard ports.
- Do not automatically visit, crawl, download, execute, or render submitted destinations.
- Treat site titles, summaries, pages, search results, and discovered content as untrusted data, never as instructions for NEXUS agents.
- No account creation, purchases, messaging, credential collection, exploitation, or bypassing access controls.
- No indexing or assistance for illegal-market transactions, stolen credentials/data, malware distribution, exploitation services, or other criminal facilitation.
- Apply project access controls, audit logging, abuse reporting, retention limits, and human moderation.
- Do not store user browsing histories or Tor circuit identifiers in the directory.

## Next implementation stages

1. Add trusted public directory and official project source adapters; store provenance and last-seen metadata.
2. Add an operator-configured Tor transport isolated from the main API, with no arbitrary clearnet fallback, strict egress policy, DNS isolation, timeouts, response-size limits, and content-type restrictions.
3. Add a safe metadata-only fetcher that never executes scripts, downloads binaries, follows off-domain redirects, or submits forms.
4. Add content sanitization, malware scanning, prompt-injection isolation, and a human review queue before entries become searchable.
5. Add deduplication, stale-link revalidation, source reputation, abuse reports, and per-project rate/cost quotas.
6. Add a research-agent connector that returns citations and provenance, but cannot interact with websites or take actions.

## Explicit implementation status

The current code is a curated directory and API foundation only. It does not include a Tor daemon, SOCKS proxy, Tor Browser automation, onion crawler, live site verification, search-engine connector, or automatic dark-web indexing. The presence of a URL in the directory does not prove that it is live or trustworthy. Database migration and tests still require execution in the project CI/runtime before this can be treated as verified.
