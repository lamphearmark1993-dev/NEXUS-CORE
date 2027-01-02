# NEXUS CORE — Student Pack integrations (prepared, not deployed)

Self-contained modules for `apps/nexus-app` (Node 22 ESM, plain `node:http`). Both are **off unless their env var is set**, so merging them changes nothing until you opt in. Tests: `npm test` (6 passing).

## 1. MongoDB Atlas data store — `mongodb/mongoState.js`
Same model as the existing PostgreSQL option: the whole workspace is one document `{_id: "main"}` in `nexus.nexus_state`, JSON file stays the fallback.

**Merge (3 small edits in `src/server.js`)**
```js
import { createMongoState } from "./mongoState.js";          // copy file next to server.js
const mongo = await createMongoState();                      // after the pg block
// in load():  if (!db && mongo) db = await mongo.load();
// in save():  if (mongo) { try { await mongo.save(db); return; } catch (e) { console.error("Mongo save failed, writing file:", e.message); } }
```
Add dependency: `npm i mongodb@6`.

**Atlas setup (free)**
1. cloud.mongodb.com → Create cluster → **M0 Free**, provider Azure, region closest to West US 3 (e.g. Azure / West US or California).
2. Database Access → add user `nexus-app` (password auto-generate) → role *readWrite* on `nexus`.
3. Network Access → add the App Service outbound IPs (Azure Portal → nexus-core-mark → Properties → Outbound IP addresses), or `0.0.0.0/0` temporarily.
4. Connect → Drivers → copy the `mongodb+srv://...` string → App Service → Environment variables → `MONGODB_URI` (and optionally `MONGODB_DB=nexus`).
5. Student credit: Organization → Billing → **Apply Credit** → `GITHUBSTUDENT50-ZELL2P` (must be applied within 12 months of claiming, so by roughly Dec 2027). M0 itself costs nothing; the credit only matters if you move to a paid tier. If Atlas asks for a card to redeem, skip it — M0 works without one.

## 2. Sentry error tracking — `sentry/sentry.js`
Account created via GitHub sign-up: org **nexus-core** (`nexus-core-bm.sentry.io`), project **nexus-core-app** (Express/Node). A live test event was sent from this module and accepted by Sentry's ingest.

**Merge**
```js
import { initSentry, withSentry } from "./sentry.js";   // first import in server.js
initSentry();
const server = http.createServer(withSentry(async (req, res) => { /* existing handler */ }));
```
Add dependency: `npm i @sentry/node@9`. Set App Service env var `SENTRY_DSN` (saved in your Hark vault as "Sentry DSN (NEXUS CORE)"). Optional: `SENTRY_TRACES_SAMPLE_RATE` (default 0.1). Auth headers, cookies and query strings are stripped before sending.

**Plan status:** free Developer plan + a separate 14-day Business trial ending Jan 16, 2027. The GitHub Student Pack Sentry offer is **not** applied: `education.github.com/pack/redeem/sentry-student` redirects back to the pack page every time (3 tries). No card on file.

## Needs Mark
- Sentry student offer: the GitHub redeem link is broken on GitHub's side. Options: retry later, or ask GitHub Education support / Sentry support (education offer) to attach it to org `nexus-core-bm`.
- MongoDB: choose whether to turn it on (it's an alternative to the still-broken Postgres link). Creating the M0 cluster + user is a 5-minute step I can do in the browser on request.
