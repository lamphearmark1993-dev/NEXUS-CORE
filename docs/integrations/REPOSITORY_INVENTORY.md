# Repository Inventory

**Status:** Snapshot of the owner's GitHub account, 2027-01-01. Six repositories exist; one is relevant to NEXUS. The NEXUS application source exists on branches of `NEXUS-CORE`, not on `main`.

## Repositories

| Repository | Fork | Language | Role | NEXUS relevance |
|---|---|---|---|---|
| `NEXUS-CORE` | no | JavaScript | Governance, architecture, and policy foundation; also carries the application on side branches | Primary. `main` holds docs, policy code, schema draft, and API contract; see branch inventory below. |
| `mmmm` | no | — | Empty repository, described as "hahaha apk" | None. No commits, no tree, nothing to build. |
| `awesome-nodejs` | yes | — | Forked reference list of Node.js packages | Background reading for the Node runtime baseline. |
| `introduction-to-git` | yes | Shell | Forked Git and VS Code tutorial | Learning material, not product code. |
| `introduction-to-github` | yes | — | Forked GitHub basics tutorial | Learning material, not product code. |
| `github-certification-guide` | yes | — | Forked GitHub certification resources | Learning material, not product code. |

## Branches of NEXUS-CORE

`main` is documentation and policy only. The application lives on unmerged branches, which is why a reading of `main` alone understates what exists in the repository.

| Branch | Contents | Relevance |
|---|---|---|
| `nexus-android-ai` | `apps/nexus-app/`: Node server, PWA client with service worker and manifest, `android/NEXUS-CORE.apk` build artifact, deploy bundle, API tests and a headless-browser UI test | The application the phone installs, including the Android package |
| `nexus-side-builds` | The same `apps/nexus-app/` tree plus `side-builds/rollforge` and `side-builds/student-pack` | Application plus unrelated side projects |
| `nexus-core-3.5.7` | `package.json` only | Version marker; no application code |
| `feature/core-foundation` | `package.json` only | Version marker; no application code |

## What this inventory settles

- **The application source is real and it is not on `main`.** `apps/nexus-app` on `nexus-android-ai` is a Node.js service with an AI chat interface and a PWA client installed on Android. `main` does not contain it, so contract and policy work on `main` cannot fix an application bug on its own.
- **No automated update path exists.** The Android artifact is a committed APK, not a release published to a store. Installing an update requires building or obtaining a new APK and installing it manually; a PWA installed from a hosted server updates only when that server deploys new assets. Nothing in this repository updates an installed app by itself.
- **Build artifacts are committed to version control.** The APK is roughly 1 MB and the deploy bundle is roughly 200 KB. That is a repository hygiene problem, not a distribution mechanism.
- **`mmmm` is empty,** so the "apk" in its description refers to nothing that currently exists in version control.

## If an Android client is the goal

Application work belongs on the branch that holds the application. Fixing reported app errors means working in `apps/nexus-app` on `nexus-android-ai`, where the chat interface, model configuration, and Android packaging actually live — not in the governance and policy files on `main`. The contract in `api/openapi/nexus-v1.yaml` and the invariants in `docs/architecture/FOUNDATION.md` describe the target those fixes should converge on, and Android 16 / API 36 evidence required by `tests/ACCEPTANCE_CRITERIA.md` remains outstanding.
