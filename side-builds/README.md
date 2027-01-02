# NEXUS side builds (branch `nexus-side-builds`)
Self-contained modules built alongside the main app, ready to merge later. Nothing here touches `apps/nexus-app`.
- `rollforge/` — ROLLFORGE dice designer web module (see its README; `npm test`).
- `lace-theory/` — LACE THEORY Collection 01: 12 designs (`designs.json`), renders, tech pack PDF (`python3 techpack.py` rebuilds it).
- `student-pack/` — MongoDB Atlas store + Sentry modules with merge instructions (`npm test`).
