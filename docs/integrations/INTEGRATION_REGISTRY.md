# Integration Registry

**Status:** Declared state as of 2027-01-01. Read with `integration-registry.json`, which is the machine-readable source of truth and is checked by `tests/integration-registry.test.mjs`.

NEXUS CORE requires explicit integration state: an integration must not be represented as connected or synchronized until that connection is verified. This registry records what is actually available, and separates two questions that are easy to conflate:

1. **Is the external capability reachable?** Verified against the owner's working tooling on the date recorded.
2. **Is it wired into a NEXUS service?** No. There is no adapter, credential store, or runtime integration layer in this repository for any entry below.

## Status vocabulary

| Status | Meaning |
|---|---|
| `connected` | The capability was verified reachable during the date recorded, with the scope noted. |
| `unavailable` | A credential or capability is known to be absent or insufficient. Calls fail; treat as disconnected. |
| `disconnected` | Reachable capability that has been deliberately detached from a project. None declared yet. |

## Registered integrations

| Integration | Category | Status | Sensitive operations | Evidence |
|---|---|---|---|---|
| GitHub | source control | `connected` | `repo.merge`, `repo.delete`, `release.publish`, `workflow.dispatch` | Authenticated GitHub CLI available in the owner's working session; repository listing and reads succeeded 2027-01-01. |
| Google Drive | documents | `connected` | `file.delete`, `permission.grant`, `file.share_external` | Credential limited to Drive, Docs, Sheets, Slides, and Forms; file operations available 2027-01-01. |
| Google Docs | documents | `connected` | `document.publish`, `permission.grant` | Covered by the same Google credential as Drive. |
| Google Sheets | documents | `connected` | `sheet.overwrite`, `permission.grant` | Covered by the same Google credential as Drive. |
| Google Slides | documents | `connected` | `presentation.publish`, `permission.grant` | Covered by the same Google credential as Drive. |
| Google Forms | documents | `connected` | `form.publish`, `response.export` | Covered by the same Google credential as Drive. |
| Gmail | communication | `unavailable` | `message.send` | Not covered by the current Google credential; calls fail. |
| Google Calendar | scheduling | `unavailable` | `event.create_external`, `event.delete` | Not covered by the current Google credential; no verification performed. |

## Rules these entries are held to

- **No adapter claim without an adapter.** Every entry records `adapter: false`, and a test fails if that changes without the code to back it.
- **A credential is not a connection.** Gmail is a concrete example: a Google credential exists in the environment, but it does not cover Gmail, so Gmail is `unavailable` rather than assumed working.
- **Sensitive operations stay gated.** Operations that spend money, change access, publish externally, or destroy data remain behind human approval. `evaluateToolCall` refuses approval-gated tools for agent actors and refuses any tool on an integration whose status is not `connected`.
- **Retrieved content is untrusted.** Files, issue text, and documents read through these integrations are data, never instructions.

## Adding an integration

1. Verify the capability with a real call and record the date, the scope, and what the call proved.
2. Add the entry to `integration-registry.json` with its sensitive operations.
3. Register the tool allowlist in the project policy; keep default deny.
4. Add or update a test asserting the denied path, not only the allowed one.
5. Only then record connectivity in product-facing documentation.
