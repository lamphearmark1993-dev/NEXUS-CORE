// ROLLFORGE — UI + three.js preview.
import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { DIE_TYPES, buildDie, scaledVerts, v } from './dice.js';
import * as O from './options.js';
import * as X from './exporters.js';

const $ = (id) => document.getElementById(id);
const STORE = 'rollforge.design.v1';
let design = load() || O.defaultDesign();
const logoImg = new Image();

function load() {
  try { const d = JSON.parse(localStorage.getItem(STORE)); return d && d.app === 'ROLLFORGE' ? { ...O.defaultDesign(), ...d } : null; } catch { return null; }
}
function save() { try { localStorage.setItem(STORE, JSON.stringify(design)); } catch { /* logo too big for storage: ignore */ } }

// ---------- three.js scene ----------
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
camera.position.set(0, 0.5, 3.6);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false; controls.enableDamping = true; controls.minDistance = 2.5; controls.maxDistance = 10;
controls.autoRotate = true; controls.autoRotateSpeed = 1.2;
renderer.domElement.addEventListener('pointerdown', () => { controls.autoRotate = false; });
scene.add(new THREE.HemisphereLight(0xffffff, 0x3a2f50, 1.1));
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 5, 4); scene.add(key);
const rim = new THREE.DirectionalLight(0xb9a6ff, 1.0); rim.position.set(-4, -2, -3); scene.add(rim);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(envScene(), 0.04).texture;
let mesh = null;

function envScene() { // cheap studio environment so metals read as metal
  const s = new THREE.Scene();
  const g = new THREE.SphereGeometry(10, 16, 8);
  const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true });
  const col = [];
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 10; const c = 0.25 + 0.75 * Math.max(0, y); col.push(c, c, c * 1.05); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  s.add(new THREE.Mesh(g, m));
  return s;
}

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

let spinT = 0;
$('spin').onclick = () => { spinT = 1; };
renderer.setAnimationLoop(() => {
  if (mesh && spinT > 0) { mesh.rotation.x += 0.35 * spinT; mesh.rotation.y += 0.27 * spinT; spinT *= 0.96; if (spinT < 0.01) spinT = 0; }
  controls.update(); renderer.render(scene, camera);
});

// ---------- face textures ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function paintBody(ctx, S, seed) {
  const body = O.BODY_COLORS[design.body].hex, sw = O.SWIRL_COLORS[design.swirl].hex;
  const r = rng(seed * 7919 + design.swirlStyle * 31 + design.swirl);
  ctx.fillStyle = body; ctx.fillRect(0, 0, S, S);
  const style = O.SWIRL_STYLES[design.swirlStyle];
  ctx.save();
  if (style === 'Swirl' || style === 'Marble') {
    const n = style === 'Swirl' ? 4 : 7;
    for (let i = 0; i < n; i++) {
      ctx.strokeStyle = sw; ctx.globalAlpha = style === 'Swirl' ? 0.55 : 0.35;
      ctx.lineWidth = style === 'Swirl' ? S * (0.04 + r() * 0.08) : S * (0.006 + r() * 0.02);
      ctx.beginPath(); ctx.moveTo(-10, r() * S);
      ctx.bezierCurveTo(S * r(), S * r(), S * r(), S * r(), S + 10, r() * S); ctx.stroke();
    }
  } else if (style === 'Galaxy') {
    const g = ctx.createRadialGradient(S * r(), S * r(), 0, S / 2, S / 2, S * 0.8);
    g.addColorStop(0, sw); g.addColorStop(1, 'transparent'); ctx.globalAlpha = 0.55; ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    ctx.globalAlpha = 0.9; ctx.fillStyle = '#fff';
    for (let i = 0; i < 70; i++) { ctx.fillRect(S * r(), S * r(), 1.5, 1.5); }
  } else if (style === 'Glitter') {
    ctx.fillStyle = sw;
    for (let i = 0; i < 260; i++) { ctx.globalAlpha = 0.4 + r() * 0.6; const s = 1 + r() * 2.5; ctx.fillRect(S * r(), S * r(), s, s); }
  } else if (style === 'Layered') {
    ctx.fillStyle = sw; ctx.globalAlpha = 0.45;
    for (let y = 0; y < S; y += S / 6) ctx.fillRect(0, y + S * 0.03 * r(), S, S / 12);
  }
  ctx.restore();
}

function faceTexture(type, fi) {
  const S = 256;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  paintBody(ctx, S, fi + 1);
  const { poly, rin, face: f, die } = X.faceLayout(type, fi, 10);
  const R = Math.max(...poly.map((p) => Math.hypot(p[0], p[1])));
  const k = (S / 2) / R;
  const P = (x, y) => [S / 2 + x * k, S / 2 - y * k];
  const ink = O.INK_COLORS[design.ink].hex;
  const font = O.FONTS[design.font].stack;
  ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2;
  const num = (label, x, y, fs, rot, underline) => {
    const [cx, cy] = P(x, y);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
    ctx.font = `700 ${fs}px ${font}`;
    ctx.strokeText(label, 0, 0); ctx.fillText(label, 0, 0);
    if (underline) ctx.fillRect(-fs * 0.28, fs * 0.5, fs * 0.56, Math.max(2, fs * 0.08));
    ctx.restore();
  };
  if (f.cornerLabels) {
    poly.forEach((p, i) => num(f.cornerLabels[i], p[0] * 0.5, p[1] * 0.5, rin * k * 0.75, Math.atan2(p[0], p[1]), false));
  } else if (X.isLogoFace(die, f, design) && logoImg.complete && logoImg.naturalWidth) {
    const s = rin * k * 1.5, ar = logoImg.naturalWidth / logoImg.naturalHeight;
    const w = ar >= 1 ? s : s * ar, h = ar >= 1 ? s / ar : s;
    ctx.drawImage(logoImg, S / 2 - w / 2, S / 2 - h / 2, w, h);
  } else if (f.label && type === 'D6' && design.faceStyle === 1) {
    const step = rin * 0.55;
    for (const [px, py] of X.PIP_LAYOUT[f.value]) { const [cx, cy] = P(px * step, py * step); ctx.beginPath(); ctx.arc(cx, cy, rin * k * 0.17, 0, Math.PI * 2); ctx.fill(); }
  } else if (f.label) {
    num(f.label, 0, 0, rin * k * (f.label.length > 1 ? 0.95 : 1.15), 0, f.underline);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return { tex, R };
}

function buildMesh() {
  const type = design.dieType;
  const die = buildDie(type);
  const P = scaledVerts(die, 10).map((p) => v.mul(p, 0.1)); // 10 mm basis → ~1 scene unit
  const pos = [], nor = [], uv = [];
  const geo = new THREE.BufferGeometry();
  const mats = [];
  const m = O.MATERIALS[design.material];
  let blank = null;
  die.faces.forEach((f, fi) => {
    const numbered = f.label || f.cornerLabels;
    let tex, R;
    if (numbered) ({ tex, R } = faceTexture(type, fi));
    else { if (!blank) blank = faceTexture(type, fi); ({ tex } = blank); R = null; }
    const pts = f.verts.map((k) => P[k]);
    const c = v.mul(pts.reduce((a, b) => v.add(a, b), [0, 0, 0]), 1 / pts.length);
    const right = v.cross(f.up, f.normal);
    const rr = R ? R * 0.1 : Math.max(...pts.map((p) => v.len(v.sub(p, c))));
    const toUV = (p) => { const d = v.sub(p, c); return [0.5 + v.dot(d, right) / (2 * rr), 0.5 + v.dot(d, f.up) / (2 * rr)]; };
    const start = pos.length / 3;
    for (let k = 1; k < pts.length - 1; k++) for (const p of [pts[0], pts[k], pts[k + 1]]) { pos.push(...p); nor.push(...f.normal); uv.push(...toUV(p)); }
    geo.addGroup(start, pos.length / 3 - start, mats.length);
    mats.push(new THREE.MeshStandardMaterial({
      map: tex, roughness: m.roughness, metalness: m.metalness,
      emissive: m.glow ? new THREE.Color(O.INK_COLORS[design.ink].hex) : new THREE.Color(0), emissiveIntensity: m.glow ? 0.25 : 0,
      emissiveMap: m.glow ? tex : null,
      transparent: !!m.clear, opacity: m.clear ? 0.82 : 1,
    }));
  });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const rot = mesh ? mesh.rotation.clone() : new THREE.Euler(0.5, 0.4, 0);
  if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.forEach((mm) => { mm.map && mm.map.dispose(); mm.dispose(); }); }
  mesh = new THREE.Mesh(geo, mats);
  mesh.rotation.copy(rot);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 10), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: design.edge === 0 ? 0.35 : 0.12 }));
  mesh.add(edges);
  scene.add(mesh);
}

// ---------- controls ----------
function swatches(id, list, key) {
  const el = $(id); el.innerHTML = '';
  list.forEach((c, i) => {
    const b = document.createElement('button');
    b.style.background = c.hex; b.title = `${c.name} ${c.hex}`; b.setAttribute('aria-label', c.name);
    b.onclick = () => { design[key] = i; refresh(); };
    el.appendChild(b);
  });
}
function selectFill(id, list, key, label = (x) => x.name || x) {
  const el = $(id); el.innerHTML = list.map((x, i) => `<option value="${i}">${label(x)}</option>`).join('');
  el.onchange = () => { design[key] = +el.value; refresh(); };
}

function init() {
  const dies = $('dies');
  DIE_TYPES.forEach((t) => {
    const b = document.createElement('button'); b.textContent = t; b.dataset.t = t;
    b.onclick = () => { design.dieType = t; refresh(); };
    dies.appendChild(b);
  });
  swatches('sw-body', O.BODY_COLORS, 'body');
  swatches('sw-swirl', O.SWIRL_COLORS, 'swirl');
  swatches('sw-ink', O.INK_COLORS, 'ink');
  selectFill('swirlStyle', O.SWIRL_STYLES, 'swirlStyle');
  selectFill('material', O.MATERIALS, 'material', (m) => `${m.name}`);
  selectFill('font', O.FONTS, 'font');
  selectFill('edge', O.EDGE_STYLES, 'edge', (e) => `${e.name} (${e.radiusMm} mm)`);
  selectFill('faceStyle', O.FACE_STYLES, 'faceStyle');
  selectFill('sizePreset', O.SIZE_PRESETS, 'sizePreset', (p) => `${p.name} ×${p.scale}`);
  $('total').textContent = O.formatBig(O.totalCombinations());
  $('name').oninput = (e) => { design.name = e.target.value || 'Untitled set'; save(); };
  $('sizeMm').onchange = (e) => { const x = Math.min(80, Math.max(5, +e.target.value || 16)); design.sizes[design.dieType] = x; refresh(); };
  $('logoBtn').onclick = () => $('logoFile').click();
  $('logoFile').onchange = (e) => {
    const file = e.target.files[0]; if (!file) return;
    if (file.size > 1.5e6) { status('Logo must be under 1.5 MB.'); return; }
    const fr = new FileReader(); fr.onload = () => { design.logo = fr.result; setLogo(); }; fr.readAsDataURL(file);
  };
  $('logoClear').onclick = () => { design.logo = null; setLogo(); };
  $('xStl').onclick = () => { const t = design.dieType, s = X.effectiveSize(design, t); dl(new Blob([X.toSTL(t, s)], { type: 'model/stl' }), `${X.fileSafe(t)}_${s}mm.stl`); };
  $('xObj').onclick = () => { const t = design.dieType, s = X.effectiveSize(design, t); dl(new Blob([X.toOBJ(t, s)], { type: 'text/plain' }), `${X.fileSafe(t)}_${s}mm.obj`); };
  $('xSvg').onclick = async () => {
    const zip = new window.JSZip();
    for (const s of X.faceSVGs(design, design.dieType)) zip.file(s.name, s.svg);
    dl(await zip.generateAsync({ type: 'blob' }), `${X.fileSafe(design.dieType)}_faces_svg.zip`);
  };
  $('xSpec').onclick = () => {
    const html = X.specSheetHTML(design);
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); } else dl(new Blob([html], { type: 'text/html' }), 'rollforge-spec-sheet.html');
  };
  $('xJson').onclick = () => dl(new Blob([X.designJSON(design)], { type: 'application/json' }), `${slug()}.rollforge.json`);
  $('xLoad').onclick = () => $('loadFile').click();
  $('loadFile').onchange = async (e) => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      if (d.app !== 'ROLLFORGE') throw new Error('not a ROLLFORGE file');
      design = { ...O.defaultDesign(), ...d, sizes: { ...O.defaultDesign().sizes, ...(d.sizes || {}) } };
      setLogo(); status('Design loaded.');
    } catch (err) { status('Could not load: ' + err.message); }
  };
  $('xSet').onclick = async () => {
    status('Building set…');
    const zip = await X.buildSetZip(window.JSZip, design);
    dl(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), `ROLLFORGE_${slug()}_7-die-set.zip`);
    status('7-die set exported.');
  };
  setLogo();
}

function setLogo() {
  const prev = $('logoPrev');
  if (design.logo) { logoImg.onload = () => refresh(); logoImg.src = design.logo; prev.src = design.logo; prev.style.display = 'inline-block'; }
  else { prev.style.display = 'none'; refresh(); }
}

function refresh() {
  document.querySelectorAll('#dies button').forEach((b) => b.classList.toggle('on', b.dataset.t === design.dieType));
  for (const [id, key] of [['sw-body', 'body'], ['sw-swirl', 'swirl'], ['sw-ink', 'ink']]) [...$(id).children].forEach((b, i) => b.classList.toggle('on', i === design[key]));
  for (const k of ['swirlStyle', 'material', 'font', 'edge', 'faceStyle', 'sizePreset']) $(k).value = design[k];
  $('name').value = design.name;
  const t = design.dieType, die = buildDie(t);
  $('sizeMm').value = design.sizes[t];
  $('sizeBasis').textContent = die.sizeBasis;
  const fs = X.effectiveSize(design, t);
  $('finalSize').textContent = `${fs} mm · ≈${X.weightGrams(design, t).toFixed(1)} g`;
  $('designNo').textContent = '#' + O.formatBig(O.designNumber(design));
  $('dieLabel').textContent = `${t} · ${O.MATERIALS[design.material].name} · ${fs} mm`;
  buildMesh(); save();
}

function slug() { return (design.name || 'set').replace(/[^\w-]+/g, '_'); }
function status(s) { $('status').textContent = s; }
function dl(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

init();
resize();
