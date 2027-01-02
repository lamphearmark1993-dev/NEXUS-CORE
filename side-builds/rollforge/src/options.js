// ROLLFORGE — design option catalogue and the exact combination counter.
const C = (name, hex) => ({ name, hex });

export const BODY_COLORS = [
  C('Obsidian', '#111114'), C('Bone', '#EDE6D6'), C('Crimson', '#B3122E'), C('Ember', '#E2542B'),
  C('Amber', '#F2A007'), C('Lemon', '#F5D90A'), C('Lime', '#8BC34A'), C('Emerald', '#0F8A5F'),
  C('Teal', '#0E8C8C'), C('Cyan', '#19B7D4'), C('Sky', '#5AA9F2'), C('Cobalt', '#1F4FD1'),
  C('Navy', '#13204A'), C('Indigo', '#3F2B96'), C('Violet', '#7B3FE4'), C('Orchid', '#C04FD0'),
  C('Magenta', '#D6247A'), C('Blush', '#F4A6B8'), C('Cream', '#F6EFD9'), C('Sand', '#CDB68A'),
  C('Copper', '#B4643C'), C('Chocolate', '#5A3421'), C('Slate', '#56606E'), C('Arctic White', '#F8FAFC'),
];
export const SWIRL_COLORS = [
  C('Pearl White', '#FFFFFF'), C('Gold', '#D4AF37'), C('Silver', '#C0C4CC'), C('Black', '#0A0A0A'),
  C('Blood Red', '#8E0B1F'), C('Flame', '#FF6A13'), C('Sunburst', '#FFC52E'), C('Acid Green', '#A8F02C'),
  C('Jade', '#2BAE7E'), C('Aqua', '#3FE0D0'), C('Ice Blue', '#A7D8FF'), C('Royal Blue', '#2443D6'),
  C('Midnight', '#1B1640'), C('Amethyst', '#9B5DE5'), C('Hot Pink', '#FF3C9E'), C('Rose Quartz', '#F7C6D9'),
  C('Peach', '#FFB38A'), C('Rust', '#A3461F'), C('Moss', '#5B6B2E'), C('Smoke', '#7D7F86'),
  C('Lavender', '#C7B8FF'), C('Mint', '#B5F5D1'), C('Bronze', '#8C6A32'), C('Opal', '#E8F1F5'),
];
export const INK_COLORS = [
  C('White', '#FFFFFF'), C('Black', '#000000'), C('Gold', '#D4AF37'), C('Silver', '#C9CED6'),
  C('Copper', '#C27A4B'), C('Red', '#D3122B'), C('Orange', '#FF7A00'), C('Yellow', '#FFE000'),
  C('Green', '#27C24C'), C('Blue', '#1E6BFF'), C('Purple', '#8A3FFC'), C('Pink', '#FF4FB0'),
  C('Teal', '#00B3A4'), C('Cream', '#F3E7C9'), C('Glow Green', '#B6FF6B'), C('Navy', '#14245C'),
];
// density g/cm^3 drives the weight estimate
export const MATERIALS = [
  { name: 'Gloss Resin', density: 1.18, roughness: 0.18, metalness: 0.0, note: 'cast polyester/acrylic resin, polished' },
  { name: 'Matte Resin', density: 1.18, roughness: 0.75, metalness: 0.0, note: 'cast resin, bead-blasted matte' },
  { name: 'Pearlescent Resin', density: 1.20, roughness: 0.3, metalness: 0.15, note: 'resin with mica pearl pigment' },
  { name: 'Glow Resin', density: 1.25, roughness: 0.35, metalness: 0.0, note: 'resin with strontium-aluminate glow powder', glow: true },
  { name: 'Clear Gem Resin', density: 1.18, roughness: 0.05, metalness: 0.0, note: 'transparent resin, sharp-edge polish', clear: true },
  { name: 'Zinc Alloy (metal)', density: 6.6, roughness: 0.3, metalness: 1.0, note: 'die-cast zinc alloy, plated' },
  { name: 'Brass', density: 8.5, roughness: 0.25, metalness: 1.0, note: 'CNC brass' },
  { name: 'Stainless Steel', density: 7.9, roughness: 0.3, metalness: 1.0, note: 'CNC 304 stainless' },
  { name: 'Anodized Aluminum', density: 2.7, roughness: 0.4, metalness: 0.9, note: 'CNC 6061 aluminum, anodized' },
  { name: 'Maple Wood', density: 0.7, roughness: 0.8, metalness: 0.0, note: 'hard maple, laser engraved, sealed' },
];
export const FONTS = [
  { name: 'Classic Serif', stack: 'Georgia, "Times New Roman", serif' },
  { name: 'Bold Sans', stack: '"Arial Black", "Helvetica Neue", Arial, sans-serif' },
  { name: 'Clean Sans', stack: 'Verdana, "Segoe UI", Roboto, sans-serif' },
  { name: 'Typewriter', stack: '"Courier New", Courier, monospace' },
  { name: 'Condensed', stack: 'Impact, "Arial Narrow", sans-serif' },
  { name: 'Humanist', stack: '"Trebuchet MS", "Gill Sans", sans-serif' },
  { name: 'Old Style', stack: '"Palatino Linotype", Palatino, "Book Antiqua", serif' },
  { name: 'Rounded', stack: '"Comic Sans MS", "Chalkboard SE", "Comic Neue", cursive' },
];
export const EDGE_STYLES = [
  { name: 'Sharp', radiusMm: 0.1 },
  { name: 'Rounded', radiusMm: 0.8 },
  { name: 'Tumbled', radiusMm: 1.5 },
];
export const SWIRL_STYLES = ['Solid', 'Swirl', 'Marble', 'Galaxy', 'Glitter', 'Layered'];
export const FACE_STYLES = ['Numerals', 'Pips (D6)'];
export const LOGO_OPTIONS = ['No logo', 'Custom logo on top face'];
export const SIZE_PRESETS = [
  { name: 'Mini', scale: 0.75 }, { name: 'Standard', scale: 1.0 }, { name: 'Large', scale: 1.25 },
  { name: 'Jumbo', scale: 1.5 }, { name: 'Giant', scale: 2.0 },
];

// Ordered dimensions of the design space. The counter is the exact product.
export const DIMENSIONS = [
  { key: 'body', label: 'Body color', list: BODY_COLORS },
  { key: 'swirl', label: 'Swirl color', list: SWIRL_COLORS },
  { key: 'swirlStyle', label: 'Swirl style', list: SWIRL_STYLES },
  { key: 'ink', label: 'Ink', list: INK_COLORS },
  { key: 'material', label: 'Material / finish', list: MATERIALS },
  { key: 'font', label: 'Font', list: FONTS },
  { key: 'edge', label: 'Edge style', list: EDGE_STYLES },
  { key: 'faceStyle', label: 'Pips vs numerals', list: FACE_STYLES },
  { key: 'logo', label: 'Logo', list: LOGO_OPTIONS },
  { key: 'sizePreset', label: 'Size preset', list: SIZE_PRESETS },
];

export function totalCombinations() {
  return DIMENSIONS.reduce((p, d) => p * BigInt(d.list.length), 1n);
}

// Mixed-radix index of the current design (1-based) — makes the counter live.
export function designNumber(design) {
  let idx = 0n;
  for (const d of DIMENSIONS) {
    const i = d.key === 'logo' ? (design.logo ? 1 : 0) : design[d.key];
    idx = idx * BigInt(d.list.length) + BigInt(i);
  }
  return idx + 1n;
}

export function formatBig(n) {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function defaultDesign() {
  return {
    app: 'ROLLFORGE', version: 1, name: 'Untitled set', dieType: 'D20',
    body: 14, swirl: 0, swirlStyle: 1, ink: 2, material: 0, font: 0, edge: 1,
    faceStyle: 0, logo: null, sizePreset: 1,
    sizes: { D2: 20, D3: 16, D4: 18, D6: 16, D8: 16, D10: 16, 'D%': 16, D12: 19, D20: 20 },
  };
}
