// ROLLFORGE — pure dice geometry + numbering (no DOM, no three.js).
// Every die is a closed convex polyhedron in unit-ish coordinates, then scaled
// to millimetres by scaleDie(). Faces are convex polygons with outward CCW
// vertex order. Numbered faces carry `value`/`label`; the D4 carries numbers at
// its vertices (`cornerLabels` on every face, one per face corner).

const PHI = (1 + Math.sqrt(5)) / 2;
const EPS = 1e-6;

export const v = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

function centroid(pts) {
  const c = [0, 0, 0];
  for (const p of pts) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  return v.mul(c, 1 / pts.length);
}

// Order a face's vertex indices CCW as seen from outside (normal toward viewer).
function orderCCW(verts, idx, n) {
  const pts = idx.map((i) => verts[i]);
  const c = centroid(pts);
  const u = v.norm(v.sub(pts[0], c));
  const w = v.cross(n, u);
  return idx
    .map((i) => { const d = v.sub(verts[i], c); return { i, a: Math.atan2(v.dot(d, w), v.dot(d, u)) }; })
    .sort((p, q) => p.a - q.a)
    .map((p) => p.i);
}

function facesFromNormals(verts, normals) {
  return normals.map((raw) => {
    const n = v.norm(raw);
    const dots = verts.map((p) => v.dot(p, n));
    const max = Math.max(...dots);
    const idx = [];
    dots.forEach((d, i) => { if (d > max - 1e-5) idx.push(i); });
    return { verts: orderCCW(verts, idx, n), normal: n };
  });
}

// Brute-force convex hull face normals: every plane through 3 vertices that has
// all vertices on one side. Fine for <= 20 vertices.
function hullNormals(verts) {
  const out = [];
  const n = verts.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) {
    let nr = v.cross(v.sub(verts[b], verts[a]), v.sub(verts[c], verts[a]));
    if (v.len(nr) < 1e-9) continue;
    nr = v.norm(nr);
    const d0 = v.dot(nr, verts[a]);
    let pos = 0, neg = 0;
    for (const p of verts) { const d = v.dot(nr, p) - d0; if (d > 1e-7) pos++; else if (d < -1e-7) neg++; }
    if (pos && neg) continue;
    if (pos) nr = v.mul(nr, -1);
    if (!out.some((m) => v.dot(m, nr) > 1 - 1e-7)) out.push(nr);
  }
  return out;
}

function cyclic(base) { // (a,b,c) -> all cyclic permutations
  const out = [];
  for (const [a, b, c] of base) out.push([a, b, c], [b, c, a], [c, a, b]);
  return out;
}
function signs(x, y, z) { // all sign variants, deduped
  const out = [];
  for (const sx of x ? [1, -1] : [1]) for (const sy of y ? [1, -1] : [1]) for (const sz of z ? [1, -1] : [1]) out.push([sx, sy, sz]);
  return out;
}
function expand(base) {
  const out = [];
  for (const p of base) for (const s of signs(p[0] !== 0, p[1] !== 0, p[2] !== 0)) out.push([p[0] * s[0], p[1] * s[1], p[2] * s[2]]);
  return out;
}

const CUBE_V = expand([[1, 1, 1]]);
const OCTA_V = expand(cyclic([[1, 0, 0]])).filter((p, i, a) => a.findIndex((q) => q.join() === p.join()) === i);
const ICOSA_V = expand(cyclic([[0, 1, PHI]]));
const DODECA_V = [...expand([[1, 1, 1]]), ...expand(cyclic([[0, 1 / PHI, PHI]]))];
const TETRA_V = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];

// Pair every face with its antipodal face (same normal, negated).
function oppositeOf(faces) {
  return faces.map((f) => faces.findIndex((g) => v.dot(f.normal, g.normal) < -1 + 1e-6));
}

// Deterministic assignment: walk faces top-to-bottom, give the next low value to
// the first unassigned face and (sum - value) to its antipode.
function assignOppositeSums(faces, count, sum) {
  const opp = oppositeOf(faces);
  const order = faces
    .map((f, i) => ({ i, z: f.normal[2], a: Math.atan2(f.normal[1], f.normal[0]) }))
    .sort((p, q) => (Math.abs(q.z - p.z) > 1e-6 ? q.z - p.z : p.a - q.a));
  let next = sum - count; // lowest value: D6 1, D8 1, D12 1, D20 1, D10 0
  const values = new Array(faces.length).fill(null);
  for (const { i } of order) {
    if (values[i] !== null) continue;
    values[i] = next; values[opp[i]] = sum - next; next++;
  }
  return values;
}

function withUp(verts, face, mode) {
  const pts = face.verts.map((i) => verts[i]);
  const c = centroid(pts);
  let target = pts[0];
  if (mode === 'edge') target = v.mul(v.add(pts[0], pts[1]), 0.5);
  let up = v.sub(target, c);
  up = v.norm(v.sub(up, v.mul(face.normal, v.dot(up, face.normal))));
  return { ...face, center: c, up };
}

function labelFor(type, value) {
  if (value === null || value === undefined) return null;
  if (type === 'D%') return value === 0 ? '00' : String(value * 10);
  return String(value);
}

function finish(type, verts, faces, extra = {}) {
  const underline = ['D10', 'D12', 'D20'].includes(type);
  faces = faces.map((f) => ({
    ...f,
    label: labelFor(type, f.value),
    underline: underline && (f.value === 6 || f.value === 9),
  }));
  return { type, verts, faces, ...extra };
}

function buildD4() {
  const verts = TETRA_V;
  const faces = facesFromNormals(verts, verts.map((p) => v.mul(p, -1))).map((f) => withUp(verts, f, 'vertex'));
  const vertexValues = [1, 2, 3, 4];
  const out = faces.map((f) => ({
    ...f, value: null,
    cornerValues: f.verts.map((i) => vertexValues[i]),
    cornerLabels: f.verts.map((i) => String(vertexValues[i])),
  }));
  return finish('D4', verts, out, { vertexValues, numbersAt: 'vertices', sizeBasis: 'edge length' });
}

function buildD6() {
  const verts = CUBE_V;
  const normals = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
  const values = [1, 6, 2, 5, 3, 4];
  const faces = facesFromNormals(verts, normals).map((f, i) => ({ ...withUp(verts, f, 'edge'), value: values[i] }));
  return finish('D6', verts, faces, { oppositeSum: 7, sizeBasis: 'face-to-face' });
}

function buildPlatonic(type, verts, normals, count, sum, upMode) {
  let faces = facesFromNormals(verts, normals).map((f) => withUp(verts, f, upMode));
  const values = assignOppositeSums(faces, count, sum);
  faces = faces.map((f, i) => ({ ...f, value: values[i] }));
  return finish(type, verts, faces, { oppositeSum: sum, sizeBasis: 'face-to-face' });
}

function buildD10(type) {
  const h = 1;
  const c36 = Math.cos(Math.PI / 5);
  const z0 = (h * (1 - c36)) / (1 + c36); // makes every kite planar
  const verts = [[0, 0, h], [0, 0, -h]];
  for (let k = 0; k < 5; k++) { const a = (2 * Math.PI * k) / 5; verts.push([Math.cos(a), Math.sin(a), z0]); }
  for (let k = 0; k < 5; k++) { const a = (2 * Math.PI * k) / 5 + Math.PI / 5; verts.push([Math.cos(a), Math.sin(a), -z0]); }
  const U = (k) => 2 + ((k % 5) + 5) % 5;
  const L = (k) => 7 + ((k % 5) + 5) % 5;
  const raw = [];
  for (let k = 0; k < 5; k++) raw.push([0, U(k), L(k), U(k + 1)]);      // upper kites
  for (let k = 0; k < 5; k++) raw.push([1, L(k + 1), U(k + 1), L(k)]);  // lower kites
  let faces = raw.map((idx) => {
    const pts = idx.map((i) => verts[i]);
    let n = v.norm(v.cross(v.sub(pts[1], pts[0]), v.sub(pts[2], pts[0])));
    if (v.dot(n, centroid(pts)) < 0) n = v.mul(n, -1);
    const apexFirst = orderCCW(verts, idx, n);
    const rot = apexFirst.indexOf(idx[0]); // start at the apex so numbers point to the pole
    const ordered = apexFirst.slice(rot).concat(apexFirst.slice(0, rot));
    return withUp(verts, { verts: ordered, normal: n }, 'vertex');
  });
  // Upper ring odds, lower ring evens; each pair of parallel faces sums to 9.
  const upper = [1, 7, 3, 9, 5];
  const opp = oppositeOf(faces);
  const values = new Array(10).fill(null);
  for (let k = 0; k < 5; k++) { values[k] = upper[k]; values[opp[k]] = 9 - upper[k]; }
  faces = faces.map((f, i) => ({ ...f, value: values[i] }));
  return finish(type, verts, faces, { oppositeSum: type === 'D%' ? 90 : 9, sizeBasis: 'face-to-face', kiteZ0: z0 });
}

function buildD2() { // coin: 48-segment cylinder, thickness 0.18 of diameter
  const N = 48, r = 1, t = 0.18;
  const verts = [];
  for (let k = 0; k < N; k++) { const a = (2 * Math.PI * k) / N; verts.push([r * Math.cos(a), r * Math.sin(a), t]); }
  for (let k = 0; k < N; k++) { const a = (2 * Math.PI * k) / N; verts.push([r * Math.cos(a), r * Math.sin(a), -t]); }
  const top = { verts: [...Array(N).keys()], normal: [0, 0, 1] };
  const bottom = { verts: [...Array(N).keys()].map((k) => N + ((N - k) % N)), normal: [0, 0, -1] };
  const faces = [
    { ...top, center: [0, 0, t], up: [0, 1, 0], value: 1 },
    { ...bottom, center: [0, 0, -t], up: [0, 1, 0], value: 2 },
  ];
  for (let k = 0; k < N; k++) {
    const k1 = (k + 1) % N;
    const a = (2 * Math.PI * (k + 0.5)) / N;
    faces.push({ verts: [k, N + k, N + k1, k1], normal: [Math.cos(a), Math.sin(a), 0], center: [0, 0, 0], up: [0, 0, 1], value: null });
  }
  return finish('D2', verts, faces, { sizeBasis: 'diameter' });
}

function buildD3() { // long triangular prism, numbers on the three long faces
  const R = 0.35, Lh = 1; // circumradius of triangle, half length (along x)
  const verts = [];
  for (const x of [Lh, -Lh]) for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + (2 * Math.PI * k) / 3; verts.push([x, R * Math.cos(a), R * Math.sin(a)]); }
  const raw = [[0, 1, 2], [5, 4, 3], [0, 3, 4, 1], [1, 4, 5, 2], [2, 5, 3, 0]];
  let faces = raw.map((idx) => {
    const pts = idx.map((i) => verts[i]);
    let n = v.norm(v.cross(v.sub(pts[1], pts[0]), v.sub(pts[2], pts[0])));
    if (v.dot(n, centroid(pts)) < 0) n = v.mul(n, -1);
    return withUp(verts, { verts: orderCCW(verts, idx, n), normal: n }, 'vertex');
  });
  const vals = [null, null, 1, 2, 3];
  faces = faces.map((f, i) => {
    if (vals[i] === null) return { ...f, value: null };
    return { ...f, up: [1, 0, 0], value: vals[i] }; // read along the prism's length
  });
  return finish('D3', verts, faces, { sizeBasis: 'length' });
}

export const DIE_TYPES = ['D2', 'D3', 'D4', 'D6', 'D8', 'D10', 'D%', 'D12', 'D20'];
export const SET_7 = ['D4', 'D6', 'D8', 'D10', 'D%', 'D12', 'D20'];
export const DEFAULT_SIZES_MM = { D2: 20, D3: 16, D4: 18, D6: 16, D8: 16, D10: 16, 'D%': 16, D12: 19, D20: 20 };
export const NUMBERED_FACES = { D2: 2, D3: 3, D4: 4, D6: 6, D8: 8, D10: 10, 'D%': 10, D12: 12, D20: 20 };

const cache = {};
export function buildDie(type) {
  if (cache[type]) return cache[type];
  let d;
  switch (type) {
    case 'D2': d = buildD2(); break;
    case 'D3': d = buildD3(); break;
    case 'D4': d = buildD4(); break;
    case 'D6': d = buildD6(); break;
    case 'D8': d = buildPlatonic('D8', OCTA_V, hullNormals(OCTA_V), 8, 9, 'vertex'); break;
    case 'D10': d = buildD10('D10'); break;
    case 'D%': d = buildD10('D%'); break;
    case 'D12': d = buildPlatonic('D12', DODECA_V, hullNormals(DODECA_V), 12, 13, 'vertex'); break;
    case 'D20': d = buildPlatonic('D20', ICOSA_V, hullNormals(ICOSA_V), 20, 21, 'vertex'); break;
    default: throw new Error('Unknown die ' + type);
  }
  cache[type] = d;
  return d;
}

// Scale factor from unit model to the requested size in mm, per the die's size basis.
export function scaleFor(die, sizeMm) {
  let ref;
  if (die.sizeBasis === 'edge length') ref = v.len(v.sub(die.verts[die.faces[0].verts[0]], die.verts[die.faces[0].verts[1]]));
  else if (die.sizeBasis === 'face-to-face') ref = 2 * v.dot(die.verts[die.faces[0].verts[0]], die.faces[0].normal);
  else if (die.sizeBasis === 'diameter') ref = 2;
  else if (die.sizeBasis === 'length') ref = 2;
  return sizeMm / ref;
}

export function scaledVerts(die, sizeMm) {
  const s = scaleFor(die, sizeMm);
  return die.verts.map((p) => v.mul(p, s));
}

// Fan-triangulate every face (faces are convex). Returns [[a,b,c],...] vertex indices, CCW outward.
export function triangles(die) {
  const out = [];
  for (const f of die.faces) for (let k = 1; k < f.verts.length - 1; k++) out.push([f.verts[0], f.verts[k], f.verts[k + 1]]);
  return out;
}

export function volumeMm3(die, sizeMm) {
  const P = scaledVerts(die, sizeMm);
  let vol = 0;
  for (const [a, b, c] of triangles(die)) vol += v.dot(P[a], v.cross(P[b], P[c])) / 6;
  return vol;
}

export function edgeCount(die) {
  const edges = new Set();
  for (const f of die.faces) for (let k = 0; k < f.verts.length; k++) {
    const a = f.verts[k], b = f.verts[(k + 1) % f.verts.length];
    edges.add(a < b ? a + '-' + b : b + '-' + a);
  }
  return edges.size;
}

export function numberedFaces(die) {
  return die.faces.filter((f) => f.value !== null && f.value !== undefined);
}

export function oppositePairs(die) {
  const nf = numberedFaces(die);
  const pairs = [];
  nf.forEach((f, i) => {
    const j = nf.findIndex((g) => v.dot(f.normal, g.normal) < -1 + 1e-6);
    if (j > i) pairs.push([f.value, nf[j].value]);
  });
  return pairs;
}

// Numbering map, face by face, for the spec sheet.
export function numberingMap(die) {
  if (die.type === 'D4') return die.vertexValues.map((val, i) => ({ item: 'vertex ' + (i + 1), value: String(val), note: 'shown at this corner on its 3 faces' }));
  const opp = oppositeOf(die.faces);
  return die.faces
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => f.label !== null)
    .map(({ f, i }) => ({
      item: 'face ' + (i + 1),
      value: f.label + (f.underline ? ' (underlined)' : ''),
      note: opp[i] >= 0 && die.faces[opp[i]].label !== null ? 'opposite ' + die.faces[opp[i]].label : '',
    }));
}

export { EPS };
