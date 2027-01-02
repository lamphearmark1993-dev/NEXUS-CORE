import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as D from '../src/dice.js';
import * as O from '../src/options.js';
import * as X from '../src/exporters.js';

const require = createRequire(import.meta.url);
const JSZip = require('../vendor/jszip.min.js'); // the same vendored build the browser uses

const FACE_COUNTS = { D4: 4, D6: 6, D8: 8, D10: 10, 'D%': 10, D12: 12, D20: 20 };
const VERT_COUNTS = { D4: 4, D6: 8, D8: 6, D10: 12, 'D%': 12, D12: 20, D20: 12 };
const FACE_SIDES = { D4: 3, D6: 4, D8: 3, D10: 4, 'D%': 4, D12: 5, D20: 3 };

test('every die type builds with the right numbered-face count', () => {
  for (const t of D.DIE_TYPES) assert.equal(D.numberedFaces(D.buildDie(t)).length || D.buildDie(t).faces.length, D.NUMBERED_FACES[t], t);
});

test('polyhedral geometry: face/vertex counts, polygon sides, Euler V-E+F=2', () => {
  for (const [t, n] of Object.entries(FACE_COUNTS)) {
    const d = D.buildDie(t);
    assert.equal(d.faces.length, n, `${t} faces`);
    assert.equal(d.verts.length, VERT_COUNTS[t], `${t} verts`);
    for (const f of d.faces) assert.equal(f.verts.length, FACE_SIDES[t], `${t} face sides`);
    assert.equal(d.verts.length - D.edgeCount(d) + d.faces.length, 2, `${t} Euler`);
  }
  for (const t of ['D2', 'D3']) { const d = D.buildDie(t); assert.equal(d.verts.length - D.edgeCount(d) + d.faces.length, 2, `${t} Euler`); }
});

test('faces are planar and convex with outward normals', () => {
  for (const t of D.DIE_TYPES) {
    const d = D.buildDie(t);
    for (const f of d.faces) {
      const d0 = D.v.dot(d.verts[f.verts[0]], f.normal);
      assert.ok(d0 > 0, `${t} outward`);
      for (const k of f.verts) assert.ok(Math.abs(D.v.dot(d.verts[k], f.normal) - d0) < 1e-9, `${t} planar`);
      for (const p of d.verts) assert.ok(D.v.dot(p, f.normal) <= d0 + 1e-9, `${t} convex`);
    }
  }
});

test('D10 is a pentagonal trapezohedron (10 congruent kites, two 5-valent apexes)', () => {
  const d = D.buildDie('D10');
  const deg = new Array(d.verts.length).fill(0);
  for (const f of d.faces) for (const k of f.verts) deg[k]++;
  assert.deepEqual(deg.slice(0, 2), [5, 5]);
  assert.ok(deg.slice(2).every((x) => x === 3));
  const kite = (f) => { const P = f.verts.map((k) => d.verts[k]); const L = (a, b) => D.v.len(D.v.sub(P[a], P[b])); return [L(0, 1), L(1, 2), L(2, 3), L(3, 0)]; };
  const ref = kite(d.faces[0]);
  assert.ok(Math.abs(ref[0] - ref[3]) < 1e-9 && Math.abs(ref[1] - ref[2]) < 1e-9, 'kite edge pairs');
  for (const f of d.faces) kite(f).forEach((x, i) => assert.ok(Math.abs(x - ref[i]) < 1e-9, 'congruent'));
});

test('standard numbering and opposite-face sums', () => {
  const sums = { D6: 7, D8: 9, D10: 9, D12: 13, D20: 21 };
  for (const [t, s] of Object.entries(sums)) {
    const d = D.buildDie(t);
    const vals = D.numberedFaces(d).map((f) => f.value).sort((a, b) => a - b);
    const lo = t === 'D10' ? 0 : 1;
    assert.deepEqual(vals, Array.from({ length: vals.length }, (_, i) => i + lo), `${t} values`);
    const pairs = D.oppositePairs(d);
    assert.equal(pairs.length, vals.length / 2, `${t} pair count`);
    for (const [a, b] of pairs) assert.equal(a + b, s, `${t} ${a}+${b}`);
  }
  const pct = D.buildDie('D%');
  assert.deepEqual(pct.faces.map((f) => f.label).sort(), ['00', '10', '20', '30', '40', '50', '60', '70', '80', '90']);
  for (const [a, b] of D.oppositePairs(pct)) assert.equal((a + b) * 10, 90);
  assert.deepEqual(D.buildDie('D2').faces.filter((f) => f.label).map((f) => f.label), ['1', '2']);
  assert.deepEqual(D.buildDie('D3').faces.filter((f) => f.label).map((f) => f.label).sort(), ['1', '2', '3']);
});

test('D4 numbers at vertices: each vertex value appears on its 3 faces, at that corner', () => {
  const d = D.buildDie('D4');
  assert.equal(d.numbersAt, 'vertices');
  const seen = {};
  for (const f of d.faces) {
    assert.equal(f.cornerLabels.length, 3);
    f.verts.forEach((k, i) => { assert.equal(f.cornerValues[i], d.vertexValues[k]); seen[k] = (seen[k] || 0) + 1; });
    assert.equal(new Set(f.cornerValues).size, 3);
  }
  assert.deepEqual(Object.values(seen), [3, 3, 3, 3]);
});

test('6 and 9 are underlined on D10/D12/D20 and nowhere else', () => {
  for (const t of D.DIE_TYPES) {
    for (const f of D.buildDie(t).faces) {
      const should = ['D10', 'D12', 'D20'].includes(t) && (f.value === 6 || f.value === 9);
      assert.equal(!!f.underline, should, `${t} ${f.label}`);
    }
  }
});

test('option counts multiply to >= 96,000,000 and counter is exact', () => {
  const total = O.totalCombinations();
  assert.ok(total >= 96_000_000n, total.toString());
  const manual = O.DIMENSIONS.reduce((p, d) => p * d.list.length, 1);
  assert.equal(total, BigInt(manual));
  assert.equal(O.BODY_COLORS.length, 24); assert.equal(O.SWIRL_COLORS.length, 24); assert.equal(O.INK_COLORS.length, 16);
  assert.equal(O.MATERIALS.length, 10); assert.equal(O.FONTS.length, 8); assert.equal(O.EDGE_STYLES.length, 3);
  // design number spans exactly 1..total
  const first = O.defaultDesign(); for (const d of O.DIMENSIONS) first[d.key] = d.key === 'logo' ? null : 0;
  const last = O.defaultDesign(); for (const d of O.DIMENSIONS) last[d.key] = d.key === 'logo' ? 'data:x' : d.list.length - 1;
  assert.equal(O.designNumber(first), 1n);
  assert.equal(O.designNumber(last), total);
});

function checkSTL(buf, type) {
  const dv = new DataView(buf);
  const n = dv.getUint32(80, true);
  assert.equal(buf.byteLength, 84 + 50 * n, `${type} STL length`);
  const edges = new Map();
  const key = (p) => p.map((x) => x.toFixed(4)).join(',');
  for (let i = 0; i < n; i++) {
    const o = 84 + 50 * i;
    const f = (j) => dv.getFloat32(o + 4 * j, true);
    const nrm = [f(0), f(1), f(2)];
    assert.ok(Math.abs(Math.hypot(...nrm) - 1) < 1e-4, `${type} unit normal`);
    const P = [[f(3), f(4), f(5)], [f(6), f(7), f(8)], [f(9), f(10), f(11)]];
    for (let k = 0; k < 3; k++) { // directed edges must pair up exactly once (watertight + consistent winding)
      const a = key(P[k]), b = key(P[(k + 1) % 3]);
      const e = a + '>' + b;
      assert.ok(!edges.has(e), `${type} duplicate directed edge`);
      edges.set(e, true);
    }
  }
  for (const e of edges.keys()) { const [a, b] = e.split('>'); assert.ok(edges.has(b + '>' + a), `${type} open edge`); }
  return n;
}

test('binary STL export is valid and watertight for every die; volume is positive', () => {
  for (const t of D.DIE_TYPES) {
    const buf = X.toSTL(t, D.DEFAULT_SIZES_MM[t]);
    const n = checkSTL(buf, t);
    assert.equal(n, D.triangles(D.buildDie(t)).length);
    assert.ok(D.volumeMm3(D.buildDie(t), 16) > 0);
  }
  // D6 at 16 mm face-to-face is a 16 mm cube = 4096 mm^3
  assert.ok(Math.abs(D.volumeMm3(D.buildDie('D6'), 16) - 4096) < 1e-6);
});

test('sizes scale correctly per size basis', () => {
  const d20 = D.buildDie('D20'); const P = D.scaledVerts(d20, 20);
  const f = d20.faces[0]; assert.ok(Math.abs(2 * D.v.dot(P[f.verts[0]], f.normal) - 20) < 1e-9);
  const d4 = D.buildDie('D4'); const Q = D.scaledVerts(d4, 18);
  assert.ok(Math.abs(D.v.len(D.v.sub(Q[0], Q[1])) - 18) < 1e-9);
});

test('OBJ, SVG, spec sheet and JSON exports are well formed', () => {
  const design = O.defaultDesign();
  for (const t of D.DIE_TYPES) {
    const obj = X.toOBJ(t, 16);
    const d = D.buildDie(t);
    assert.equal(obj.split('\n').filter((l) => l.startsWith('v ')).length, d.verts.length);
    assert.equal(obj.split('\n').filter((l) => l.startsWith('f ')).length, d.faces.length);
    const svgs = X.faceSVGs(design, t);
    assert.equal(svgs.length, D.NUMBERED_FACES[t], `${t} svg count`);
    for (const s of svgs) { assert.match(s.svg, /^<\?xml/); assert.match(s.svg, /<svg [^>]*viewBox=/); assert.match(s.svg, /<\/svg>\s*$/); }
  }
  const d20svg = X.faceSVGs(design, 'D20').find((s) => s.name.endsWith('_6.svg')).svg;
  assert.match(d20svg, /<rect /, 'underline on 6');
  const spec = X.specSheetHTML(design);
  for (const s of ['±0.1 mm', '0.5 mm', 'Pantone', 'Packaging notes', 'Opposite faces sum to 21', 'Numbers at vertices']) assert.ok(spec.includes(s), s);
  const j = JSON.parse(X.designJSON(design));
  assert.equal(j.app, 'ROLLFORGE'); assert.equal(BigInt(j.totalCombinations), O.totalCombinations());
  const pipDesign = { ...design, faceStyle: 1 };
  assert.equal((X.faceSVG(pipDesign, 'D6', D.buildDie('D6').faces.findIndex((f) => f.value === 6)).match(/<circle/g) || []).length, 6, 'six pips on the 6 face');
});

test('"Export full 7-die set" ZIP contains valid STL/OBJ/SVG for all 7 dice plus spec + JSON', async () => {
  const design = { ...O.defaultDesign(), name: 'Test Set', logo: 'data:image/png;base64,iVBORw0KGgo=' };
  const zip = await X.buildSetZip(JSZip, design);
  const bytes = await zip.generateAsync({ type: 'uint8array' });
  assert.equal(bytes[0], 0x50); assert.equal(bytes[1], 0x4b); // "PK"
  const re = await JSZip.loadAsync(bytes);
  const names = Object.keys(re.files);
  for (const t of D.SET_7) {
    const f = X.fileSafe(t);
    const stl = names.find((n) => n.includes(`/${f}/`) && n.endsWith('.stl'));
    assert.ok(stl, `${t} stl present`);
    checkSTL((await re.file(stl).async('uint8array')).buffer, t);
    assert.ok(names.find((n) => n.includes(`/${f}/`) && n.endsWith('.obj')), `${t} obj`);
    assert.equal(names.filter((n) => n.includes(`/${f}/faces/`) && n.endsWith('.svg')).length, D.NUMBERED_FACES[t], `${t} svgs`);
  }
  assert.ok(names.some((n) => n.endsWith('spec-sheet.html')));
  assert.ok(names.some((n) => n.endsWith('design.json')));
  assert.ok(names.some((n) => n.endsWith('logo.png')));
});
