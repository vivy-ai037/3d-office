// Deterministic guardrail for the cream style (Leo 2027-01-01:
// 「把現有所有模型都用奶油色風格」). Asserts, with no rendering:
//   1. every catalogue kind has a cream context (no kind can ship
//      without a cream decision) and no stale context entries;
//   2. every wall/door/window style and floor style has a cream
//      context, keys exactly matching the registries;
//   3. authored palettes (palette.ts, floorStyle OFFICE_STYLE/WOOD,
//      door/window frames, floor canvas palettes) are cream-family;
//   4. the remap folds representative old colours (teal, black,
//      saturated green/blue/red, grey) into the cream family, is
//      idempotent on cream colours, lifts teal/black chairs to
//      cream fabric, keeps toilet-sign icon hue + screen blue;
//   5. every furniture GLB's authored vertex colours, remapped the
//      way assetLibrary does at load, land in the cream family
//      (sign icons / screen faces are the documented exceptions);
//   6. colours that bypass mat() in scene.ts (direct materials,
//      emissives, setHex, canvas hexes) are cream or on the
//      functional-exception allowlist below — a new saturated
//      teal/black/blue literal on a bypass path FAILS;
//   7. the central paths stay wired: mat() remaps, assetLibrary
//      remaps COLOR_0, wallTexture remaps pixels, thumbnail cache
//      is version-keyed, characters/health/UI never import it.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CREAM_KIND_CONTEXT, CREAM_WALL_CONTEXT, CREAM_FLOOR_CONTEXT,
  CREAM_STYLE_VERSION, creamRemapHex, creamRemapLinearRgb,
  isCreamFamily,
} from '../client/src/office/creamStyle.js';
import { WALL_STYLES } from '../client/src/office/wallSystem.js';
import { FLOOR_STYLES } from '../client/src/office/floorSystem.js';
import { DOOR_STYLES, WINDOW_STYLES }
  from '../client/src/office/doorAttach.js';
import { OFFICE_STYLE } from '../client/src/office/floorStyle.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');
const scene = read('client/src/office/scene.ts');
const catalog = read('client/src/office/catalog.ts');
const palette = read('client/src/office/palette.ts');
const assetLib = read('client/src/office/assetLibrary.js');

let pass = 0, fail = 0;
const ok = (c, name) => { c ? pass++ : (fail++, console.log('FAIL', name)); };
const hx = n => '#' + n.toString(16).padStart(6, '0');
const lum = n => {
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255,
    b = (n & 255) / 255;
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
};

// 1. catalogue coverage
const kindsBlock = catalog.slice(catalog.indexOf('export const BM_KINDS'),
  catalog.indexOf('\n};', catalog.indexOf('export const BM_KINDS')));
const kinds = [...kindsBlock.matchAll(/^\s{2}(\w+):\{/gm)].map(m => m[1]);
ok(kinds.length >= 58, `catalogue kinds parsed (${kinds.length})`);
for (const k of kinds)
  ok(k in CREAM_KIND_CONTEXT, `kind ${k} has cream context`);
for (const k of Object.keys(CREAM_KIND_CONTEXT))
  ok(kinds.includes(k), `cream context ${k} is a real kind`);

// 2. style coverage
const sameKeys = (a, b) =>
  JSON.stringify(Object.keys(a).sort()) ===
  JSON.stringify(Object.keys(b).sort());
ok(Object.keys(WALL_STYLES).every(k => k in CREAM_WALL_CONTEXT),
  `wall styles covered (${Object.keys(WALL_STYLES).join(',')})`);
ok(Object.keys(DOOR_STYLES).every(k => k in CREAM_WALL_CONTEXT),
  'door styles covered (incl. legacy double_glass)');
ok(Object.keys(WINDOW_STYLES).every(k => k in CREAM_WALL_CONTEXT),
  'window styles covered (incl. legacy fixed_glass)');
ok(sameKeys(CREAM_FLOOR_CONTEXT, FLOOR_STYLES),
  `floor styles covered (${Object.keys(FLOOR_STYLES).join(',')})`);

// 3. authored palettes are cream
const paletteBlock = palette.slice(palette.indexOf('OFFICE_PALETTE = {'),
  palette.indexOf('} as const;'));
for (const m of paletteBlock.matchAll(/(\w+):\s*(0x[0-9a-f]{6})/g))
  ok(isCreamFamily(parseInt(m[2], 16)),
    `palette ${m[1]} ${m[2]} cream`);
const styleNums = [];
(function collect(v) {
  if (typeof v === 'number') styleNums.push(v);
  else if (Array.isArray(v)) v.forEach(collect);
})(Object.values(OFFICE_STYLE));
for (const n of styleNums)
  ok(isCreamFamily(n), `OFFICE_STYLE ${hx(n)} cream`);
const frameBlock = scene.slice(scene.indexOf('var DOOR_WINDOW_FRAME='),
  scene.indexOf('};', scene.indexOf('var DOOR_WINDOW_FRAME=')));
for (const m of frameBlock.matchAll(/(\w+):(0x[0-9a-f]{6})/g))
  ok(isCreamFamily(parseInt(m[2], 16)),
    `door/window frame ${m[1]} ${m[2]} cream`);
const floorPal = scene.slice(scene.indexOf('var P={oak:'),
  scene.indexOf('[style]||', scene.indexOf('var P={oak:')));
for (const m of floorPal.matchAll(/#([0-9a-f]{6})/g))
  ok(isCreamFamily(parseInt(m[1], 16)),
    `floor palette #${m[1]} cream`);

// 4. remap behaviour
const OLD = [0x5fb8a6, 0x63b18e, 0x4e9678, 0x159a9c, 0x2b2f36,
  0x111111, 0x5dbb63, 0x8fd07a, 0xef6f6c, 0x8ec9e8, 0x5da8d8,
  0x93a8b8, 0xa9744f, 0x6b5138, 0xf6c453, 0xb79ced, 0xef8fb5,
  0xc6ccd1, 0x9aa2a9, 0x7a5230, 0x2e8b6e, 0x3b4a5a];
for (const c of OLD)
  ok(isCreamFamily(creamRemapHex(c)),
    `remap ${hx(c)} -> ${hx(creamRemapHex(c))} cream`);
for (const c of [0xfff9e8, 0xf2e6d3, 0xd9b98f, 0xc9d2b8, 0xead9c2])
  ok(creamRemapHex(c) === c, `cream ${hx(c)} idempotent`);
const chairTeal = creamRemapHex(0x228888, { context: 'chair' });
const chairBlack = creamRemapHex(0x333333, { context: 'chair' });
ok(lum(chairTeal) > 0.62 && isCreamFamily(chairTeal),
  `teal chair -> cream fabric ${hx(chairTeal)}`);
ok(lum(chairBlack) > 0.68 && isCreamFamily(chairBlack),
  `black chair -> cream fabric ${hx(chairBlack)}`);
const signIcon = creamRemapHex(0x00aaaa, { context: 'sign' });
const signPlate = creamRemapHex(0xccdddd, { context: 'sign' });
ok(isCreamFamily(signPlate), `sign plate cream ${hx(signPlate)}`);
ok(((signIcon >> 8) & 255) > ((signIcon >> 16) & 255) + 30,
  `sign icon hue kept ${hx(signIcon)}`);
const screenBlue = creamRemapHex(0x3d9bc4, { context: 'screen' });
ok((screenBlue & 255) > ((screenBlue >> 16) & 255) + 30,
  `screen blue kept ${hx(screenBlue)}`);
const leaf = creamRemapHex(0x55aa44, { context: 'plant' });
ok(isCreamFamily(leaf) && ((leaf >> 8) & 255) >= ((leaf >> 16) & 255),
  `leaf -> pale sage ${hx(leaf)}`);

// 5. furniture GLB vertex colours through the load-time remap
const GLB_KIND = {
  'desk-nook-coffee': 'nook_coffee', 'desk-nook-journal': 'nook_journal',
  'desk-nook-lamp': 'nook_lamp', 'desk-nook-planter': 'nook_planter',
  'floor-bonsai': 'plant', 'office-chair-black': 'chair',
  'office-chair-teal': 'chair', 'pc-desk': 'pc_desk',
  'sofa-v2': 'sofa', 'table-oak': 'table',
  'toilet-men-sign': 'toilet_men_sign',
  'toilet-women-sign': 'toilet_women_sign',
  'workstation-desk-5': 'workstation',
};
const linToSrgb = c => c <= 0.0031308 ? c * 12.92
  : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
let glbChecked = 0, glbColours = 0;
for (const file of readdirSync(join(root, 'client/src/assets/furniture'))) {
  if (!file.endsWith('.glb') || file.startsWith('wall-')) continue;
  const base = file.replace(/(-lite)?\.glb$/, '');
  const kind = GLB_KIND[base];
  ok(!!kind, `GLB ${file} mapped to a kind`);
  if (!kind) continue;
  const buf = readFileSync(join(root, 'client/src/assets/furniture', file));
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binOff = 20 + jsonLen + 8;
  const context = CREAM_KIND_CONTEXT[kind];
  const seen = new Set();
  let bad = 0, total = 0;
  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives) {
      const ai = prim.attributes?.COLOR_0;
      if (ai === undefined) {
        // material-colour GLB (table-oak): baseColorFactor remap
        const mat = gltf.materials?.[prim.material];
        const f = mat?.pbrMetallicRoughness?.baseColorFactor;
        if (f) {
          const [r, g, b] = creamRemapLinearRgb(f[0], f[1], f[2],
            { context });
          const hex = (Math.round(linToSrgb(r) * 255) << 16) |
            (Math.round(linToSrgb(g) * 255) << 8) |
            Math.round(linToSrgb(b) * 255);
          total++; glbColours++;
          if (!isCreamFamily(hex)) bad++;
        }
        continue;
      }
      const acc = gltf.accessors[ai];
      const bv = gltf.bufferViews[acc.bufferView];
      const start = binOff + (bv.byteOffset || 0) + (acc.byteOffset || 0);
      const comp = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type];
      const size = { 5126: 4, 5123: 2, 5121: 1 }[acc.componentType];
      const stride = bv.byteStride || size * comp;
      for (let i = 0; i < acc.count; i++) {
        const vals = [];
        for (let c = 0; c < 3; c++) {
          const o = start + i * stride + c * size;
          vals.push(acc.componentType === 5126 ? buf.readFloatLE(o)
            : acc.componentType === 5123 ? buf.readUInt16LE(o) / 65535
            : buf.readUInt8(o) / 255);
        }
        const key = vals.map(v => v.toFixed(3)).join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        const [r, g, b] = creamRemapLinearRgb(vals[0], vals[1], vals[2],
          { context });
        const hex = (Math.round(linToSrgb(r) * 255) << 16) |
          (Math.round(linToSrgb(g) * 255) << 8) |
          Math.round(linToSrgb(b) * 255);
        total++; glbColours++;
        // documented exceptions: sign icons keep hue, screen faces
        // keep saturated blue — everything else must be cream
        const excused = (context === 'sign' || context === 'screen') &&
          !isCreamFamily(hex);
        if (!isCreamFamily(hex) && !excused) bad++;
      }
    }
  }
  glbChecked++;
  ok(total > 0 && bad === 0,
    `GLB ${file} (${kind}/${context}) ${total} colours cream, ${bad} residual`);
}
ok(glbChecked >= 20, `furniture GLBs checked (${glbChecked})`);

// 6. bypass-path literals: cream or documented exception
const DIRECT_EXCEPTIONS = new Set([
  'ffffff', // foam / stars / selection white
  'fff3b0', // lightning bolt (weather)
  'ffe2ae', // lamp bulb glow
  'ffbe55', // lamp shade emissive
  'ff5a4e', // indicator LED
  '9fc8d8', '5da8c4', // pc_desk screen face
  '7fd4f2', '3d9bc4', // TV screen face
  'bfe9f7', '5da8d8', // workstation screen face
  'f28c3c', 'e86a1c', // fireplace flame
  '111111', // selection outline (functional contrast)
  'cfe0d8', '8fb8a8', 'bcd8d2', '7fa8a0', 'e8f0e4', '9ab8a4', // water
  'f6efdc', 'd9d2bd', // moon
]);
const directRe = /new THREE\.(?:MeshStandardMaterial|MeshBasicMaterial|MeshPhysicalMaterial|LineBasicMaterial|LineDashedMaterial|PointsMaterial|SpriteMaterial)\(\{color:(0x[0-9a-f]{6})/g;
for (const m of scene.matchAll(directRe)) {
  const hex = m[1].slice(2);
  ok(isCreamFamily(parseInt(hex, 16)) || DIRECT_EXCEPTIONS.has(hex),
    `direct material ${m[1]} cream or exception`);
}
for (const m of scene.matchAll(/emissive:(0x[0-9a-f]{6})/g)) {
  const hex = m[1].slice(2);
  ok(isCreamFamily(parseInt(hex, 16)) || DIRECT_EXCEPTIONS.has(hex),
    `emissive ${m[1]} cream or exception`);
}
const SETHEX_EXCEPTIONS = new Set([
  'ffbe55', // lamp emissive
  'fff3d0', 'ff9a4d', 'fff0b8', 'ffa050', // sun / golden hour
  'fff6dd', '8fa8d8', 'ffc9a0', '24382e', // hemi day/night sky
  'ffe0b0', // glass night warm
]);
for (const m of scene.matchAll(/setHex\((0x[0-9a-f]{6})/g)) {
  const hex = m[1].slice(2);
  ok(isCreamFamily(parseInt(hex, 16)) || SETHEX_EXCEPTIONS.has(hex),
    `setHex ${m[1]} cream or exception`);
}
const CANVAS_EXCEPTIONS = new Set([
  // health bar / status (never washed out)
  '1f7a4a', '2e9e63', 'b02a26', 'e04b3a', 'e2f4e5', 'fde8e5',
  'a9bfcc', 'e3e8ec',
  // monitor screen content
  '33544a', '3d5a73', '2a9d8f', 'bfe6f7', 'cfe0dc', 'eef6f2',
  'f6c453', '7d94a6', 'ef6f6c',
  '57c6e6', // sea (environment)
  '4a8a8a', '5ea8a8', 'c97a7a', 'df9a9a', // toilet-sign icons
  'e8a83c', '5da8d8', 'e56aa0', '79c25f', // character identity accents
  '4e9678', '63b18e', '3d7ea6', 'c98a1b', // roomSign inputs (remapped)
  'ffd98a', // spark sprite
]);
for (const m of scene.matchAll(/'#([0-9a-f]{6})'/g)) {
  const hex = m[1];
  ok(isCreamFamily(parseInt(hex, 16)) || CANVAS_EXCEPTIONS.has(hex),
    `canvas #${hex} cream or exception`);
}

// 7. central paths wired; characters/health/UI untouched
ok(/function mat\(c,r,m\)\{return new THREE\.MeshStandardMaterial\(\{color:creamRemapHex\(c\)/.test(scene),
  'mat() routes through creamRemapHex');
ok(assetLib.includes('creamRemapLinearRgb') &&
  assetLib.includes('CREAM_KIND_CONTEXT[asset.kind]'),
  'assetLibrary remaps GLB colours by kind');
ok(assetLib.includes('m.map?.image?.width') &&
  assetLib.includes('creamRemapRgb(') &&
  assetLib.includes('new T.CanvasTexture(cv)'),
  'assetLibrary remaps GLB base-colour texture pixels');
// textured GLBs on disk: wall GLBs render via scene wallTexture()
// pixel remap; any textured furniture GLB goes through the
// assetLibrary map remap above — no textured path is uncovered
let texturedGlbs = 0;
for (const file of readdirSync(join(root, 'client/src/assets/furniture'))) {
  if (!file.endsWith('.glb')) continue;
  const buf = readFileSync(join(root, 'client/src/assets/furniture', file));
  const gltf = JSON.parse(
    buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
  const textured = (gltf.materials || []).some(m =>
    m.pbrMetallicRoughness?.baseColorTexture);
  if (textured) {
    texturedGlbs++;
    ok(file.startsWith('wall-') ||
      assetLib.includes('m.map?.image?.width'),
      `textured GLB ${file} has a cream texture path`);
  }
}
ok(texturedGlbs > 0, `textured GLBs scanned (${texturedGlbs})`);
ok(scene.includes('creamRemapRgb(px[i]/255'),
  'wallTexture remaps texture pixels');
ok(scene.includes("CREAM_STYLE_VERSION+':'+entry.key"),
  'thumbnail cache version-keyed (' + CREAM_STYLE_VERSION + ')');
for (const f of ['baseMaps.js', 'dashboard.js', 'wardrobe.js',
  'guests.js'])
  ok(!read('client/src/office/' + f).includes('creamStyle'),
    `${f} (character/health/identity) not cream-remapped`);

console.log(`check-cream-style: ${pass} PASS, ${fail} FAIL ` +
  `(${kinds.length} kinds, ${glbChecked} GLBs, ${glbColours} GLB colours)`);
process.exit(fail ? 1 : 0);
