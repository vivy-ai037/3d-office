// Central cream-style colour mapping (Leo 2027-01-01: 「把現有所有
// 模型都用奶油色風格」, approved preview palette: cream #FFF9E8,
// oat #F2E6D3, light wood #D9B98F, sage #C9D2B8 accent only,
// apricot #EAD9C2). Every office-model rendering path routes its
// colours through here so no kind can be missed and future models
// inherit the style by construction:
//
//   - procedural furniture/structure: scene.ts mat() + direct
//     material colours
//   - furniture GLBs: assetLibrary.js remaps COLOR_0 vertex colours
//     and material baseColorFactor at load (geometry/animation
//     untouched; characters never pass through here)
//   - wall textures: scene.ts wallTexture() remaps pixels at load
//   - floor canvas textures / merged vertex-colour floors:
//     floor palettes + floorStyle.js mergedBoxGeometry
//   - catalogue thumbnails + build ghost: built from the same
//     procedural builders, so they inherit the remap
//
// The remap preserves lightness tiers (dark details stay dark warm
// brown, mid tones become light wood / apricot, lights become oat /
// cream) and folds hue families into the cream palette (greens and
// teals -> pale sage, reds/pinks -> muted rose-apricot, blues ->
// sage-oat, greys/black -> warm cream-brown), so wood / fabric /
// metal / glass / plant stay distinguishable without any teal,
// black or high-saturation leftovers.
//
// Functional exceptions (readability, never washed out): screen
// content (saturated blue in screen context), toilet-sign icons
// (sign context keeps icon hue, softened), plus everything that
// never routes here — health bars, status colours, UI, speech /
// emoji, character GLBs (CEO/COO/Vivy identity models), sky/sea/
// weather, lamp glow, flame and indicator lights.
// scripts/check-cream-style.mjs asserts catalogue/style coverage
// and scans for residual old colours outside these exceptions.

export const CREAM_PALETTE = {
  cream: 0xfff9e8, oat: 0xf2e6d3, lightWood: 0xd9b98f,
  sage: 0xc9d2b8, apricot: 0xead9c2, ink: 0x5b4636,
};

// Outdoor grass (Leo 2027-01-01 clarification: 「奶油色係淺色風格
// 好似動森咁，唔係全黃/奶油白」): the lawn is a light cream GREEN
// in the Animal Crossing sense — pale, soft, but unmistakably green
// (green channel dominant), never the grey-sage #c9d2b8 the first
// cream pass used, which read as cream-white/yellow outdoors. Other
// cream models keep the palette above; only grass (island lawn +
// grass floor tiles) uses these. CSS strings: both consumers are
// canvas textures.
export const CREAM_GRASS = {
  base: '#b7e28f',  // pale cream green, the lawn field
  mid: '#a3d97a',   // checker / triangle shade
  deep: '#79b657',  // speckle / deepest soft green
  light: 'rgba(255,249,232,.12)', // cream triangle highlight
  shade: 'rgba(92,160,74,.14)',   // soft green triangle shade
};

// Bump when the mapping changes: catalogue thumbnail cache keys and
// wall-texture processing key off this so no stale-colour thumbnail
// can survive a palette change.
export const CREAM_STYLE_VERSION = 'cream-v3';

// Per-kind remap context. Every catalogue kind must appear here
// (check-cream-style asserts it against catalog.ts BM_KINDS), so a
// new kind cannot ship without a cream decision.
export const CREAM_KIND_CONTEXT = {
  wall: 'structure', door: 'structure', stairs: 'structure',
  railing: 'structure', curtain: 'fabric', floor: 'floor',
  desk: 'furniture', chair: 'chair', workstation: 'screen',
  pc_desk: 'screen', reception_counter: 'furniture',
  task_board: 'board', whiteboard: 'board', bookshelf: 'furniture',
  counter: 'furniture', printer: 'appliance', tv: 'screen',
  sofa: 'fabric', armchair: 'fabric', cat_chair: 'fabric',
  table: 'furniture', bed: 'fabric', smallbed: 'fabric',
  wardrobe: 'furniture', fridge: 'appliance', sink: 'appliance',
  toilet: 'appliance', bathtub: 'appliance', aquarium: 'water',
  fireplace: 'furniture', vending: 'appliance',
  pooltable: 'furniture', piano: 'furniture',
  coffee_machine: 'appliance', microwave: 'appliance',
  water_dispenser: 'water', snack_rack: 'furniture',
  fountain: 'water', bench: 'furniture', cherry_tree: 'plant',
  flowerbed: 'plant', tree: 'plant', plant: 'plant', rug: 'fabric',
  lamp: 'lamp', pendant_light: 'lamp', sign: 'sign',
  screen: 'fabric', painting: 'decor', mirror: 'glass',
  clock: 'decor', telescope: 'appliance', nook_lamp: 'lamp',
  nook_coffee: 'decor', nook_planter: 'plant',
  nook_journal: 'decor', toilet_men_sign: 'sign',
  toilet_women_sign: 'sign',
};

// Wall / door / window styles share the wall-style keys; floor
// styles are their own registry. Contexts tune the pixel remap
// (glass stays pale/translucent, wood keeps grain contrast,
// microcement warms from grey to oat).
export const CREAM_WALL_CONTEXT = {
  cream_panel: 'wall', mint_glass: 'wallGlass', wood_slat: 'wood',
  cream_padded: 'wallFabric', cream_brick: 'wall', oak_plank: 'wood',
  grey_microcement: 'wall',
  // legacy attachment styles (existing scene doors/windows):
  // frosted-glass leaf/pane, already cream glass in the renderer
  double_glass: 'glass', fixed_glass: 'glass',
  single_glass: 'glass', single_wood: 'wood', open_frame: 'structure',
};
export const CREAM_FLOOR_CONTEXT = {
  oak: 'wood', dark: 'wood', white: 'floor', marble: 'floor',
  tatami: 'floor', stone: 'floor', grass: 'plant', sand: 'floor',
  concrete: 'floor', carpet: 'fabric', plain: 'floor',
};

// Colours allowed to stay outside the cream family, with the reason.
// check-cream-style scans scene sources for saturated teal/black/
// blue literals and fails on anything not listed here (by hex).
export const CREAM_FUNCTIONAL_EXCEPTIONS = {
  'screen content': 'monitor/TV canvas + emissive screen faces',
  'toilet sign icons': 'gender icon hue kept (softened) for contrast',
  'health/status/UI': 'dashboard, HUD CSS, speech/emoji sprites',
  'characters': 'CEO/COO/Vivy GLBs keep authored textures',
  'sky/sea/weather': 'environment, not office models',
  'lamp glow/flame/indicators': 'light emission + status LEDs',
  'ghost invalid tint': 'placement validity must read instantly',
};

const clamp01 = v => Math.max(0, Math.min(1, v));
const mix = (a, b, t) => a + (b - a) * t;

function rgbToHsl(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2, d = max - min;
  if (d < 1e-6) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return [h, s, l];
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  if (s < 1e-6) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = t => {
    t = ((t % 1) + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}

// Warm neutral ramp by target lightness: dark warm brown -> wood ->
// apricot -> oat -> cream. This is the spine every colour lands on.
const RAMP = [
  [0.16, 0x4a3828], [0.28, 0x74563c], [0.42, 0xb08d64],
  [0.56, 0xd3b58c], [0.68, 0xe0c49c], [0.79, 0xead9c2],
  [0.88, 0xf2e6d3], [0.96, 0xfff9e8],
].map(([l, hex]) => [l,
  ((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255,
  (hex & 255) / 255]);

function rampAt(l) {
  if (l <= RAMP[0][0]) return RAMP[0].slice(1);
  for (let i = 1; i < RAMP.length; i++) {
    if (l <= RAMP[i][0]) {
      const [l0, ...a] = RAMP[i - 1], [l1, ...b] = RAMP[i];
      const t = (l - l0) / (l1 - l0);
      return [mix(a[0], b[0], t), mix(a[1], b[1], t),
        mix(a[2], b[2], t)];
    }
  }
  return RAMP[RAMP.length - 1].slice(1);
}

// Hue family -> (target hue, blend strength at full saturation).
// Greens/teals fold to sage (plants keep a pale green read, teal
// furniture becomes sage-cream fabric), blues to sage-oat, purples
// to muted mauve-apricot, reds/pinks to rose-apricot, warm hues
// stay warm. Strength scales with original saturation, so greys
// land on the pure warm ramp.
function familyOf(h) {
  if (h < 14 || h >= 345) return [16, 0.52];        // red -> rose
  if (h < 45) return [33, 0.30];                    // orange/brown
  if (h < 70) return [44, 0.34];                    // yellow/gold
  if (h < 165) return [92, 0.78];                   // green -> sage
  if (h < 200) return [96, 0.58];                   // teal -> sage
  if (h < 255) return [100, 0.30];                  // blue -> sage-oat
  if (h < 300) return [338, 0.30];                  // purple -> mauve
  return [348, 0.40];                               // pink -> rose
}

// Core remap: sRGB components 0..1 -> cream sRGB components.
// opts: { context } from CREAM_KIND_CONTEXT / CREAM_WALL_CONTEXT.
export function creamRemapRgb(r, g, b, opts) {
  const context = opts?.context || 'furniture';
  const [h, s, l] = rgbToHsl(r, g, b);
  // Already in the cream family at a lifted lightness: pass through
  // unchanged so double application (authored cream palette values
  // routed through mat(), floor vertex colours) is idempotent.
  const chroma0 = Math.max(r, g, b) - Math.min(r, g, b);
  if (l >= 0.62 && chroma0 <= 0.32 &&
      (h <= 72 || (h >= 72 && h <= 135) || h >= 330 || s <= 0.10) &&
      r >= b)
    return [r, g, b];

  // Screen content: saturated blue/cyan faces keep their hue
  // (softened) so monitors/TVs still read as screens; bezels and
  // bodies are unsaturated/dark and fall through to cream.
  if (context === 'screen' && h >= 190 && h <= 245 && s > 0.28) {
    return hslToRgb(h, Math.min(s, 0.55), clamp01(0.30 + l * 0.62));
  }
  // Toilet-sign icons: saturated icon colour keeps its hue
  // (softened, contrast preserved against the cream plate).
  if (context === 'sign' && s > 0.30) {
    return hslToRgb(h, Math.min(s * 0.45, 0.30),
      clamp01(0.38 + l * 0.40));
  }
  // Water: keep a pale aqua read, pulled toward sage-cream.
  if (context === 'water' && h >= 160 && h <= 230 && s > 0.18) {
    return hslToRgb(168, Math.min(s * 0.45, 0.30),
      clamp01(0.52 + l * 0.42));
  }

  // Lightness: lift into the cream range while preserving tiers.
  // Chairs lift harder (teal/black fabric -> cream fabric, frame ->
  // warm oat); glass stays very pale; plants keep mid depth so
  // foliage reads against cream pots/walls.
  let l2;
  if (context === 'chair') l2 = 0.58 + l * 0.38;
  else if (context === 'glass') l2 = 0.82 + l * 0.15;
  // Wall textures (Leo 2027-01-01 「d wall 又冇晒貼圖」): the generic
  // 0.24+l*0.70 lift halved wood/oak pattern contrast and pushed
  // mint glass to near-white, so at panorama distance the 7 styles
  // read as one plain cream wall. Wall contexts keep most of the
  // authored lightness range (grooves/frames stay visibly darker
  // than the field) while hue still folds into the cream family;
  // scene.ts then stretches pattern contrast around the mean
  // (CREAM_WALL_CONTRAST) so each style's figure survives.
  else if (context === 'wall' || context === 'wood' ||
      context === 'wallFabric') l2 = 0.10 + l * 0.86;
  else if (context === 'wallGlass') l2 = 0.48 + l * 0.48;
  else if (context === 'plant') l2 = 0.30 + l * 0.58;
  else if (context === 'fabric') l2 = 0.32 + l * 0.64;
  else l2 = 0.24 + l * 0.70;
  if (l > 0.86 && context !== 'chair') l2 = Math.max(l2, l - 0.03);
  l2 = clamp01(l2);

  const base = rampAt(l2);
  const [fh, strength] = familyOf(h);
  // Family tint at the same lightness, muted saturation; blend by
  // original saturation so near-greys stay warm-neutral.
  const tintSat = context === 'plant' ? 0.40 : 0.36;
  const tint = hslToRgb(fh, tintSat, l2);
  let t = Math.min(1, s * 1.6) * strength;
  if (context === 'plant' && h >= 60 && h < 200) t = Math.max(t, 0.55);
  if (context === 'glass') t *= 0.6;
  let out = [mix(base[0], tint[0], t), mix(base[1], tint[1], t),
    mix(base[2], tint[2], t)];
  // Black/grey chair fabric -> cream fabric (not tan): pull
  // low-saturation chair colours toward oat.
  if (context === 'chair' && s < 0.28) {
    const oat = rampAt(0.88);
    out = out.map((v, i) => mix(v, oat[i], 0.45));
  }
  return out;
}

// Wall-pattern contrast stretch (Leo 2027-01-01 wall-texture
// regression): after the per-pixel cream remap, scene.ts stretches
// each channel's deviation from the texture mean by this factor, so
// the mean stays exactly the cream colour the remap chose while
// grooves / slats / brick joints / padded seams / glass frames keep
// a visible figure at panorama distance. Factors by wall context;
// check-wall-textures.mjs decodes the real textures and asserts the
// post-remap luminance spread stays above threshold per style.
export const CREAM_WALL_CONTRAST = {
  wall: 1.7, wood: 1.55, wallGlass: 1.5, wallFabric: 1.6,
};
export function creamPatternContrast(rgb, mean, context) {
  const k = CREAM_WALL_CONTRAST[context] || 1;
  return rgb.map((v, i) => clamp01(mean[i] + (v - mean[i]) * k));
}

export function creamRemapHex(hex, opts) {
  const r = ((hex >> 16) & 255) / 255, g = ((hex >> 8) & 255) / 255,
    b = (hex & 255) / 255;
  const [or, og, ob] = creamRemapRgb(r, g, b, opts);
  return (Math.round(clamp01(or) * 255) << 16) |
    (Math.round(clamp01(og) * 255) << 8) |
    Math.round(clamp01(ob) * 255);
}

// CSS colour string ('#rrggbb') -> remapped '#rrggbb', for canvas
// sign/board palettes. Non-hex input passes through unchanged.
export function creamRemapCss(css, opts) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(css || ''));
  if (!m) return css;
  return '#' + creamRemapHex(parseInt(m[1], 16), opts)
    .toString(16).padStart(6, '0');
}

// glTF COLOR_0 / baseColorFactor are linear-sRGB: convert to sRGB,
// remap, convert back. Alpha (4th component) is never touched.
const linToSrgb = c => c <= 0.0031308 ? c * 12.92
  : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
const srgbToLin = c => c <= 0.04045 ? c / 12.92
  : Math.pow((c + 0.055) / 1.055, 2.4);

export function creamRemapLinearRgb(r, g, b, opts) {
  const [or, og, ob] = creamRemapRgb(
    linToSrgb(clamp01(r)), linToSrgb(clamp01(g)),
    linToSrgb(clamp01(b)), opts);
  return [srgbToLin(or), srgbToLin(og), srgbToLin(ob)];
}

// Is a colour inside the cream family? Warm hues (red->yellow),
// sage greens, or near-neutral warm; lightness lifted out of the
// black range. Used by the deterministic check (functional
// exceptions are asserted separately, never through here).
export function isCreamFamily(hex) {
  const r = ((hex >> 16) & 255) / 255, g = ((hex >> 8) & 255) / 255,
    b = (hex & 255) / 255;
  const [h, s, l] = rgbToHsl(r, g, b);
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  if (l < 0.14) return false;                    // no black left
  if (chroma > 0.42) return false;               // no high saturation
  if (s <= 0.16 || chroma <= 0.05) return r >= b; // neutral = warm
  return h <= 72 || (h >= 72 && h <= 135) || h >= 330;
}
