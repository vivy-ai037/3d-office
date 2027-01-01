// Guardrail (Leo 2027-01-01 "d wall 而家冇貼圖"): every WALL_STYLES
// texture key must resolve in WALL_TEXTURE_DATA to a non-empty
// data:image URI. The keys are hyphenated ('wall-wood-slat'); the
// underscore legacy kind names ('wall_wood_slat') miss the lookup and
// TextureLoader silently loads '' — all walls render plain white.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { WALL_STYLES } from '../client/src/office/wallSystem.js';
import {
  CREAM_WALL_CONTEXT, creamRemapRgb, creamPatternContrast,
  isCreamFamily,
} from '../client/src/office/creamStyle.js';

let pass = 0, fail = 0;
const ok = (c, name) => { c ? pass++ : (fail++, console.log('FAIL', name)); };

const src = readFileSync(
  new URL('../client/src/assets/wall-textures-data.ts', import.meta.url), 'utf8');
const data = {};
for (const m of src.matchAll(/"([^"]+)":\s*"(data:image\/[^"]*)"/g))
  data[m[1]] = m[2];
ok(Object.keys(data).length > 0, 'WALL_TEXTURE_DATA parsed non-empty');
// Leo 2027-01-01: exactly 7 wall texture styles — his picks
// 1,2,3,4,6,7,9 from the 10-design sheet (5/8/10 dropped).
// 1/2/3 keep the original ids with new textures; 4/6/7/9 are new.
const EXPECTED = ['cream_panel', 'mint_glass', 'wood_slat',
  'cream_padded', 'cream_brick', 'oak_plank', 'grey_microcement'];
ok(Object.keys(WALL_STYLES).length === 7,
  `7 wall styles registered (${Object.keys(WALL_STYLES).join(',')})`);
ok(Object.keys(data).length === 7,
  `7 wall textures embedded (${Object.keys(data).join(',')})`);
for (const style of EXPECTED)
  ok(style in WALL_STYLES, `style ${style} registered`);
for (const orig of ['wood_slat', 'cream_panel', 'mint_glass'])
  ok(orig in WALL_STYLES, `original style ${orig} kept (scene walls unchanged)`);

for (const [style, def] of Object.entries(WALL_STYLES)) {
  const uri = data[def.texture];
  ok(typeof uri === 'string' && uri.length > 0,
    `${style}: texture key '${def.texture}' exists in WALL_TEXTURE_DATA`);
  ok(typeof uri === 'string' && uri.startsWith('data:image/') && uri.length > 1000,
    `${style}: '${def.texture}' is a real data:image URI (${uri ? uri.length : 0} chars)`);
}
// No orphan texture data either: a renamed style must not strand data.
for (const key of Object.keys(data))
  ok(Object.values(WALL_STYLES).some(d => d.texture === key),
    `texture data '${key}' is used by a wall style`);

// --- Leo 2027-01-01 regression #2: 「d wall 又冇晒貼圖」 after the
// cream-style remap (v77). Two failure modes, both guarded here:
// (a) map present but pattern gone at upload: wallTexture's canvas
//     started 4x4 and resized in onload; three r160/WebGL2 allocates
//     immutable texStorage at first-upload size, so the 512x640
//     re-upload into 4x4 storage failed and walls kept the blank
//     placeholder. The canvas must be born at final size, never
//     resized, and no cream path may clear a material map.
// (b) map present but pattern washed out by the remap: decode the
//     REAL embedded JPEGs, run the exact cream remap + pattern
//     contrast scene.ts runs, and assert per-style luminance spread
//     survives with a cream (not near-white) mean, and that the 7
//     style signatures stay distinguishable.
const scene = readFileSync(
  new URL('../client/src/office/scene.ts', import.meta.url), 'utf8');
const assetLib = readFileSync(
  new URL('../client/src/office/assetLibrary.js', import.meta.url), 'utf8');
const texW = Number(scene.match(/var WALL_TEX_W=(\d+),WALL_TEX_H=(\d+);/)?.[1]);
const texH = Number(scene.match(/var WALL_TEX_W=(\d+),WALL_TEX_H=(\d+);/)?.[2]);
ok(texW > 0 && texH > 0, `WALL_TEX_W/H constants parsed (${texW}x${texH})`);
const wallTexBlock = scene.slice(scene.indexOf('function wallTexture(style){'),
  scene.indexOf('function wallMaterial(style,uv){'));
ok(wallTexBlock.includes('cv.width=WALL_TEX_W;cv.height=WALL_TEX_H;'),
  'wall canvas born at final texture size');
ok(!/cv\.(width|height)\s*=\s*img\./.test(wallTexBlock) &&
  !wallTexBlock.includes('cv.width=cv.height=4'),
  'wall canvas never resized after creation (texStorage regression)');
ok(wallTexBlock.includes('cx.drawImage(img,0,0,WALL_TEX_W,WALL_TEX_H);'),
  'wall image drawn into same-size canvas');
ok(/fillStyle='#f2e6d3'/.test(wallTexBlock),
  'wall placeholder is cream fill, not transparent black');
ok(wallTexBlock.includes('creamPatternContrast('),
  'wallTexture applies pattern contrast stretch');
ok(/new THREE\.MeshStandardMaterial\(\{map:tx,/.test(scene),
  'wallMaterial material carries non-empty map');
ok(scene.includes('?wallMaterial(doorStyle,{u0:0,v0:0,u1:1,v1:1})'),
  'door leaf shares wallMaterial texture path');
for (const [name, code] of [['scene.ts', scene], ['assetLibrary.js', assetLib]])
  ok(!/\.map\s*=\s*(null|undefined)/.test(code),
    `${name}: cream path never clears material.map`);

// JPEG dimensions from SOF markers must equal the canvas constants,
// or the same-size draw would silently stretch/crop a new texture.
function jpegDims(buf) {
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xc3)
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}
// Minimal PNG decoder (8-bit RGB/RGBA, no interlace) for the
// Bun.Image-converted pixels — deterministic, no new dependency.
function decodePng(buf) {
  let off = 8, w = 0, h = 0, colorType = 6;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    if (type === 'IHDR') {
      w = buf.readUInt32BE(off + 8); h = buf.readUInt32BE(off + 12);
      colorType = buf[off + 17];
    } else if (type === 'IDAT') idat.push(buf.subarray(off + 8, off + 8 + len));
    off += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b),
      pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const prev = y ? out.subarray((y - 1) * stride, y * stride) : null;
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev ? prev[x] : 0;
      const c = prev && x >= bpp ? prev[x - bpp] : 0;
      const pred = filter === 1 ? a : filter === 2 ? b
        : filter === 3 ? (a + b) >> 1 : filter === 4 ? paeth(a, b, c) : 0;
      cur[x] = (row[x] + pred) & 255;
    }
  }
  return { w, h, bpp, px: out };
}
const lumStats = lums => {
  const m = lums.reduce((s, v) => s + v, 0) / lums.length;
  const sd = Math.sqrt(lums.reduce((s, v) => s + (v - m) ** 2, 0) / lums.length);
  const sorted = [...lums].sort((a, b) => a - b);
  return { m, sd, p5: sorted[Math.floor(sorted.length / 20)],
    p95: sorted[sorted.length - Math.floor(sorted.length / 20)] };
};
ok(typeof Bun !== 'undefined' && !!Bun.Image,
  'Bun.Image available for pixel decode (run checks with bun)');
const signatures = {};
if (typeof Bun !== 'undefined' && Bun.Image) {
  for (const style of EXPECTED) {
    const uri = data[WALL_STYLES[style].texture];
    const jpg = Buffer.from(uri.split(',')[1], 'base64');
    const dims = jpegDims(jpg);
    ok(dims && dims.w === texW && dims.h === texH,
      `${style}: JPEG ${dims?.w}x${dims?.h} == canvas ${texW}x${texH}`);
    const png = Buffer.from(await new Bun.Image(jpg).png().bytes());
    const { w, h, bpp, px } = decodePng(png);
    ok(w === texW && h === texH, `${style}: decoded ${w}x${h}`);
    const ctxName = CREAM_WALL_CONTEXT[style];
    const rawLum = [], remapped = [];
    const sum = [0, 0, 0];
    for (let i = 0; i < px.length; i += bpp) {
      rawLum.push((px[i] + px[i + 1] + px[i + 2]) / 3);
      const rgb = creamRemapRgb(px[i] / 255, px[i + 1] / 255,
        px[i + 2] / 255, { context: ctxName });
      remapped.push(rgb);
      sum[0] += rgb[0]; sum[1] += rgb[1]; sum[2] += rgb[2];
    }
    const mean = sum.map(s => s / remapped.length);
    const afterLum = [], rowMean = new Array(h).fill(0),
      colMean = new Array(w).fill(0);
    remapped.forEach((rgb, idx) => {
      const out = creamPatternContrast(rgb, mean, ctxName);
      const lum = (out[0] + out[1] + out[2]) / 3 * 255;
      afterLum.push(lum);
      rowMean[Math.floor(idx / w)] += lum / w;
      colMean[idx % w] += lum / h;
    });
    const before = lumStats(rawLum), after = lumStats(afterLum);
    const meanHex = (Math.round(mean[0] * 255) << 16) |
      (Math.round(mean[1] * 255) << 8) | Math.round(mean[2] * 255);
    ok(before.sd >= 8,
      `${style}: authored texture has pattern (lum sd ${before.sd.toFixed(1)})`);
    ok(after.sd >= 10 && after.sd >= before.sd * 0.85,
      `${style}: pattern survives cream remap (sd ${before.sd.toFixed(1)} -> ${after.sd.toFixed(1)})`);
    ok(after.p95 - after.p5 >= 30,
      `${style}: post-remap p95-p5 ${(after.p95 - after.p5).toFixed(0)} >= 30`);
    ok(isCreamFamily(meanHex) && after.m >= 150 && after.m <= 232,
      `${style}: cream mean #${meanHex.toString(16).padStart(6, '0')} lum ${after.m.toFixed(0)} (not washed white)`);
    signatures[style] = [mean[0] * 255, mean[1] * 255, mean[2] * 255,
      after.sd, lumStats(rowMean).sd, lumStats(colMean).sd];
    console.log(`  ${style}: sd ${before.sd.toFixed(1)}->${after.sd.toFixed(1)}` +
      ` p5 ${after.p5.toFixed(0)} p95 ${after.p95.toFixed(0)}` +
      ` meanRGB ${mean.map(v => Math.round(v * 255)).join(',')}` +
      ` rowSd ${signatures[style][4].toFixed(1)} colSd ${signatures[style][5].toFixed(1)}`);
  }
  const styles = Object.keys(signatures);
  for (let a = 0; a < styles.length; a++)
    for (let b = a + 1; b < styles.length; b++) {
      const va = signatures[styles[a]], vb = signatures[styles[b]];
      const dist = Math.hypot(...va.map((v, i) => v - vb[i]));
      ok(dist > 8,
        `${styles[a]} vs ${styles[b]} distinguishable (signature dist ${dist.toFixed(1)})`);
    }
}

console.log(`check-wall-textures: ${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
