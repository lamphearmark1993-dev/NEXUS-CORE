# ROLLFORGE — Dice Designer (NEXUS side build)

Self-contained, phone-first web module. Open `index.html` from any static server (`python3 -m http.server` in this folder). No CDN: three.js r160, OrbitControls and JSZip 3.10.1 are vendored in `vendor/`.

- Dice: D2 (coin), D3 (triangular prism), D4 (numbers at vertices), D6, D8, D10 (pentagonal trapezohedron, planar kites), D% (00–90), D12, D20.
- Numbering: opposite faces sum D6=7, D8=9, D10=9 (D% 90), D12=13, D20=21; 6 and 9 underlined on D10/D12/D20.
- Options: 24 body × 24 swirl × 6 swirl styles × 16 ink × 10 materials × 8 fonts × 3 edges × 2 face styles × 2 logo × 5 size presets = **265,420,800** looks per die, with a live "design #N" counter.
- Exports: binary STL + OBJ per die (mm, watertight), per-face 1:1 SVG artwork, printable spec sheet (sizes, ±0.1 mm tolerance, numbering map, material + density weight estimate, hex + Pantone placeholder, ink, font, edge radius, 0.5 mm engraving depth, packaging notes), design JSON (save/load), and **Export full 7-die set** ZIP.
- Tests: `npm install && npm test` → 12 passing (geometry counts, planarity/convexity, Euler, trapezohedron, opposite sums, D4 vertex numbering, underline rule, counter ≥ 96M, STL watertight validity, OBJ/SVG/spec/JSON, full-set ZIP round trip). `tools/smoke.py` = headless browser smoke test (renders every die, exports the set, zero console errors).

Merge into NEXUS: copy this folder to `apps/nexus-app/public/rollforge/` and link it from the ROLLFORGE project card. No server code needed.

Notes: STL/OBJ are sharp-edge masters; edge radius is specified on the spec sheet for tooling. Logo replaces the highest face on every die except the D4.
