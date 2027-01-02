// ROLLFORGE — manufacturer exports (pure; works in the browser and in Node).
import { buildDie, scaledVerts, triangles, volumeMm3, numberingMap, v, SET_7 } from './dice.js';
import { BODY_COLORS, SWIRL_COLORS, SWIRL_STYLES, INK_COLORS, MATERIALS, FONTS, EDGE_STYLES, SIZE_PRESETS, FACE_STYLES, designNumber, totalCombinations, formatBig } from './options.js';

export const TOLERANCE_MM = 0.1;
export const ENGRAVE_DEPTH_MM = 0.5;

export function effectiveSize(design, type) {
  return +(design.sizes[type] * SIZE_PRESETS[design.sizePreset].scale).toFixed(2);
}

// ---------- STL (binary) ----------
export function toSTL(type, sizeMm) {
  const die = buildDie(type);
  const P = scaledVerts(die, sizeMm);
  const tris = triangles(die);
  const buf = new ArrayBuffer(84 + 50 * tris.length);
  const dv = new DataView(buf);
  const header = `ROLLFORGE ${type} ${sizeMm}mm binary STL`.padEnd(80, ' ');
  for (let i = 0; i < 80; i++) dv.setUint8(i, header.charCodeAt(i) & 0x7f);
  dv.setUint32(80, tris.length, true);
  let o = 84;
  for (const [a, b, c] of tris) {
    const n = v.norm(v.cross(v.sub(P[b], P[a]), v.sub(P[c], P[a])));
    for (const x of [n, P[a], P[b], P[c]]) for (let k = 0; k < 3; k++) { dv.setFloat32(o, x[k], true); o += 4; }
    dv.setUint16(o, 0, true); o += 2;
  }
  return buf;
}

// ---------- OBJ ----------
export function toOBJ(type, sizeMm) {
  const die = buildDie(type);
  const P = scaledVerts(die, sizeMm);
  const lines = [`# ROLLFORGE ${type} — ${sizeMm} mm (${die.sizeBasis}), units: millimetres`, `o ${type.replace('%', 'pct')}`];
  for (const p of P) lines.push(`v ${p.map((x) => x.toFixed(5)).join(' ')}`);
  die.faces.forEach((f, i) => {
    const tag = f.label ? `value_${f.label}` : (f.cornerLabels ? `corners_${f.cornerLabels.join('-')}` : 'blank');
    lines.push(`g face_${i + 1}_${tag}`);
    lines.push('f ' + f.verts.map((k) => k + 1).join(' '));
  });
  return lines.join('\n') + '\n';
}

// ---------- per-face 2D layout ----------
export function faceLayout(type, faceIndex, sizeMm) {
  const die = buildDie(type);
  const P = scaledVerts(die, sizeMm);
  const f = die.faces[faceIndex];
  const pts = f.verts.map((k) => P[k]);
  const c = v.mul(pts.reduce((a, b) => v.add(a, b), [0, 0, 0]), 1 / pts.length);
  const right = v.cross(f.up, f.normal);
  const poly = pts.map((p) => { const d = v.sub(p, c); return [v.dot(d, right), v.dot(d, f.up)]; });
  let rin = Infinity;
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k], b = poly[(k + 1) % poly.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    rin = Math.min(rin, Math.abs(ex * a[1] - ey * a[0]) / Math.hypot(ex, ey));
  }
  return { poly, rin, face: f, die };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export const PIP_LAYOUT = {
  1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]],
  4: [[-1, 1], [1, 1], [-1, -1], [1, -1]], 5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
  6: [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]],
};

export function isLogoFace(die, f, design) {
  if (!design.logo || die.type === 'D4' || f.value === null) return false;
  const max = Math.max(...die.faces.filter((g) => g.value !== null).map((g) => g.value));
  return f.value === max;
}

export function faceSVG(design, type, faceIndex) {
  const size = effectiveSize(design, type);
  const { poly, rin, face: f, die } = faceLayout(type, faceIndex, size);
  const ink = INK_COLORS[design.ink].hex;
  const font = FONTS[design.font].stack;
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => -p[1]);
  const pad = 1;
  const minX = Math.min(...xs) - pad, minY = Math.min(...ys) - pad;
  const w = Math.max(...xs) - Math.min(...xs) + 2 * pad, h = Math.max(...ys) - Math.min(...ys) + 2 * pad;
  const outline = poly.map((p) => `${p[0].toFixed(3)},${(-p[1]).toFixed(3)}`).join(' ');
  const parts = [];
  const text = (label, x, y, fs, rot = 0, underline = false) => {
    parts.push(`<text x="${x.toFixed(3)}" y="${y.toFixed(3)}" font-family="${esc(font)}" font-size="${fs.toFixed(3)}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${ink}" transform="rotate(${rot.toFixed(2)} ${x.toFixed(3)} ${y.toFixed(3)})">${esc(label)}</text>`);
    if (underline) {
      const uw = fs * 0.55, uy = y + fs * 0.52;
      parts.push(`<rect x="${(x - uw / 2).toFixed(3)}" y="${uy.toFixed(3)}" width="${uw.toFixed(3)}" height="${(fs * 0.08).toFixed(3)}" fill="${ink}" transform="rotate(${rot.toFixed(2)} ${x.toFixed(3)} ${y.toFixed(3)})"/>`);
    }
  };
  if (f.cornerLabels) { // D4: numbers at vertices, tops pointing to their corner
    poly.forEach((p, k) => {
      const x = p[0] * 0.5, y = -p[1] * 0.5;
      const rot = (Math.atan2(p[0], p[1]) * 180) / Math.PI;
      text(f.cornerLabels[k], x, y, rin * 0.75, rot);
    });
  } else if (isLogoFace(die, f, design)) {
    const s = rin * 1.5;
    parts.push(`<image href="${esc(design.logo)}" x="${(-s / 2).toFixed(3)}" y="${(-s / 2).toFixed(3)}" width="${s.toFixed(3)}" height="${s.toFixed(3)}" preserveAspectRatio="xMidYMid meet"/>`);
  } else if (f.label && type === 'D6' && design.faceStyle === 1) {
    const step = rin * 0.55, r = rin * 0.17;
    for (const [px, py] of PIP_LAYOUT[f.value]) parts.push(`<circle cx="${(px * step).toFixed(3)}" cy="${(-py * step).toFixed(3)}" r="${r.toFixed(3)}" fill="${ink}"/>`);
  } else if (f.label) {
    const fs = rin * (f.label.length > 1 ? 0.95 : 1.15);
    text(f.label, 0, 0, fs, 0, f.underline);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(3)}mm" height="${h.toFixed(3)}mm" viewBox="${minX.toFixed(3)} ${minY.toFixed(3)} ${w.toFixed(3)} ${h.toFixed(3)}">
  <title>ROLLFORGE ${esc(type)} face ${faceIndex + 1}${f.label ? ' value ' + esc(f.label) : ''}</title>
  <desc>Units mm. Engraving depth ${ENGRAVE_DEPTH_MM} mm, tolerance ±${TOLERANCE_MM} mm. Ink ${ink} (${esc(INK_COLORS[design.ink].name)}). Outline = cut line, not printed.</desc>
  <polygon points="${outline}" fill="none" stroke="#FF00FF" stroke-width="0.05"/>
  ${parts.join('\n  ')}
</svg>
`;
}

export function faceSVGs(design, type) {
  const die = buildDie(type);
  return die.faces
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => f.label || f.cornerLabels)
    .map(({ f, i }) => ({ name: `${fileSafe(type)}_face${String(i + 1).padStart(2, '0')}_${f.label || f.cornerLabels.join('-')}.svg`, svg: faceSVG(design, type, i) }));
}

export function fileSafe(type) { return type.replace('%', 'pct'); }

// ---------- weight + spec ----------
export function weightGrams(design, type) {
  const vol = volumeMm3(buildDie(type), effectiveSize(design, type));
  return (vol / 1000) * MATERIALS[design.material].density;
}

export function designJSON(design) {
  return JSON.stringify({ ...design, exportedAt: new Date().toISOString(), designNumber: designNumber(design).toString(), totalCombinations: totalCombinations().toString() }, null, 2);
}

export function specSheetHTML(design, types = SET_7) {
  const m = MATERIALS[design.material], e = EDGE_STYLES[design.edge];
  const sw = (c) => `<span class="sw" style="background:${c.hex}"></span>${esc(c.name)} <code>${c.hex}</code> · Pantone: TBD (match to hex)`;
  const rows = types.map((t) => {
    const die = buildDie(t);
    const size = effectiveSize(design, t);
    return `<tr><td>${esc(t)}</td><td>${size} mm</td><td>${die.sizeBasis}</td><td>±${TOLERANCE_MM} mm</td><td>${(volumeMm3(die, size) / 1000).toFixed(2)} cm³</td><td>${weightGrams(design, t).toFixed(1)} g</td></tr>`;
  }).join('');
  const maps = types.map((t) => {
    const die = buildDie(t);
    const items = numberingMap(die).map((r) => `<li><b>${esc(r.item)}</b>: ${esc(r.value)}${r.note ? ' — ' + esc(r.note) : ''}</li>`).join('');
    const rule = die.type === 'D4' ? 'Numbers at vertices; result = number at the top corner.' : die.oppositeSum ? `Opposite faces sum to ${die.oppositeSum}.` : '';
    return `<div class="map"><h3>${esc(t)}</h3><p>${rule}${['D10', 'D12', 'D20'].includes(t) ? ' 6 and 9 underlined.' : ''}</p><ol>${items}</ol></div>`;
  }).join('');
  const total = types.reduce((s, t) => s + weightGrams(design, t), 0);
  return `<!doctype html><html><head><meta charset="utf-8"><title>ROLLFORGE spec — ${esc(design.name)}</title>
<style>body{font:13px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;margin:24px;color:#111}h1{margin:0}h2{border-bottom:2px solid #111;padding-bottom:2px;margin-top:22px}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbb;padding:4px 6px;text-align:left}.sw{display:inline-block;width:12px;height:12px;border:1px solid #777;vertical-align:middle;margin-right:4px}
.maps{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}.map{border:1px solid #ccc;padding:6px}.map h3{margin:0}.map ol{padding-left:18px;margin:4px 0}code{font-size:12px}
@media print{body{margin:10mm}.noprint{display:none}}</style></head><body>
<button class="noprint" onclick="print()">Print</button>
<h1>ROLLFORGE — Manufacturer Spec Sheet</h1>
<p><b>Design:</b> ${esc(design.name)} · <b>Design #</b>${formatBig(designNumber(design))} of ${formatBig(totalCombinations())} · Generated ${new Date().toISOString().slice(0, 10)}</p>
<h2>Dice and sizes</h2>
<table><tr><th>Die</th><th>Size</th><th>Measured as</th><th>Tolerance</th><th>Volume</th><th>Est. weight</th></tr>${rows}
<tr><td colspan="5"><b>Set total</b></td><td><b>${total.toFixed(1)} g</b></td></tr></table>
<p>Weight = solid volume (sharp-edge model) × material density ${m.density} g/cm³; edge rounding and engraving reduce it by roughly 2–6%.</p>
<h2>Material and finish</h2>
<p><b>${esc(m.name)}</b> — ${esc(m.note)} · density ${m.density} g/cm³</p>
<p><b>Body:</b> ${sw(BODY_COLORS[design.body])}<br><b>Swirl:</b> ${sw(SWIRL_COLORS[design.swirl])} · style ${esc(SWIRL_STYLES[design.swirlStyle])}<br>
<b>Ink (number fill):</b> ${sw(INK_COLORS[design.ink])}</p>
<h2>Numbering and artwork</h2>
<p><b>Font:</b> ${esc(FONTS[design.font].name)} (${esc(FONTS[design.font].stack)}) · <b>Face style:</b> ${esc(FACE_STYLES[design.faceStyle])}${design.faceStyle === 1 ? ' (pips on D6 only; other dice numerals)' : ''}
· <b>Logo:</b> ${design.logo ? 'custom logo replaces the highest face on each die except D4 (file included)' : 'none'}</p>
<p><b>Engraving depth:</b> ${ENGRAVE_DEPTH_MM} mm, ink-filled flush · <b>Edge style:</b> ${esc(e.name)}, radius ${e.radiusMm} mm (STL/OBJ are sharp-edge masters; apply radius in tooling) · per-face SVG artwork supplied at 1:1 mm.</p>
<div class="maps">${maps}</div>
<h2>Packaging notes</h2>
<ul><li>Each 7-die set (D4, D6, D8, D10, D%, D12, D20) in a clear polybag, then a rigid clamshell or velvet drawstring pouch; metal dice in foam-insert box.</li>
<li>Color-match physical swatch to hex before production; confirm Pantone TCX/C codes at sample stage.</li>
<li>Pre-production sample set required for approval; QC: drop 10 random dice per 1,000 for balance and ink fill.</li>
<li>Outer carton labeled with design name, design #, material and quantity.</li></ul>
</body></html>`;
}

// ---------- ZIPs ----------
export async function buildDieZip(JSZip, design, type) {
  const zip = new JSZip();
  addDie(zip, design, type, '');
  zip.file('spec-sheet.html', specSheetHTML(design, [type]));
  zip.file('design.json', designJSON(design));
  return zip;
}

function addDie(zip, design, type, prefix) {
  const size = effectiveSize(design, type);
  const base = `${prefix}${fileSafe(type)}/`;
  zip.file(`${base}${fileSafe(type)}_${size}mm.stl`, new Uint8Array(toSTL(type, size)));
  zip.file(`${base}${fileSafe(type)}_${size}mm.obj`, toOBJ(type, size));
  for (const s of faceSVGs(design, type)) zip.file(`${base}faces/${s.name}`, s.svg);
}

export async function buildSetZip(JSZip, design) {
  const zip = new JSZip();
  const root = `ROLLFORGE_${design.name.replace(/[^\w-]+/g, '_') || 'set'}/`;
  for (const t of SET_7) addDie(zip, design, t, root);
  zip.file(`${root}spec-sheet.html`, specSheetHTML(design, SET_7));
  zip.file(`${root}design.json`, designJSON(design));
  if (design.logo && design.logo.startsWith('data:')) {
    const [meta, b64] = design.logo.split(',');
    const ext = (meta.match(/image\/(\w+)/) || [, 'png'])[1];
    zip.file(`${root}logo.${ext}`, b64, { base64: true });
  }
  zip.file(`${root}README.txt`, `ROLLFORGE 7-die set export\nUnits: millimetres. STL = binary, watertight, sharp-edge masters. OBJ groups name each face and its value.\nfaces/*.svg = 1:1 engraving artwork per face (magenta outline = face boundary, not printed).\nspec-sheet.html = open in a browser and print to PDF.\n`);
  return zip;
}
