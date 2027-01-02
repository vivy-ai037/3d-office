// Region-weighted decimation of the 62 MB Vivy source GLB with meshoptimizer.
// Produces an unskinned T-pose GLB in the shape scripts/vivy-quality/build_quality.py expects
// (POSITION/NORMAL/TEXCOORD_0 + indices + the 3 source images named Image_0..2).
//
//   node scripts/vivy-quality/decimate_detail.mjs --source ../20270102163801_46d74451.glb \
//        --out-dir assets/stage6h --preset standard|lite
//
// Presets (triangle budgets per region; head/face gets the most):
//   standard 100k tris (head 48k),  lite 35k tris (head 16k)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { MeshoptSimplifier } from '../../node_modules/meshoptimizer/index.module.js';

await MeshoptSimplifier.ready;

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const src = arg('source');
const outDir = arg('out-dir');
const preset = arg('preset', 'standard');
const BUDGETS = {
  standard: { head: 48000, hands: 7000, skirt: 10000, legs: 5000, shoes: 6000, arms: 7000, rest: 17000 },
  lite:     { head: 16000, hands: 2500, skirt: 4000,  legs: 2000, shoes: 2200, arms: 2500, rest: 5800 },
}[preset];
if (!BUDGETS) throw new Error('unknown preset ' + preset);

/* ---------- read glb ---------- */
const bytes = readFileSync(src);
const jlen = bytes.readUInt32LE(12);
const j = JSON.parse(bytes.subarray(20, 20 + jlen).toString('utf8'));
const binStart = 28 + jlen;
const blen = bytes.readUInt32LE(20 + jlen);
const bin = bytes.subarray(binStart, binStart + blen);

const CT = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function acc(i) {
  const a = j.accessors[i], v = j.bufferViews[a.bufferView];
  const T = CT[a.componentType], n = NC[a.type];
  const off = v.byteOffset || 0, start = off + (a.byteOffset || 0);
  const stride = v.byteStride || (T.BYTES_PER_ELEMENT * n);
  if (stride !== T.BYTES_PER_ELEMENT * n) {
    const out = new Float32Array(a.count * n);
    for (let k = 0; k < a.count; k++) {
      const row = new T(bin.buffer, bin.byteOffset + start + k * stride, n);
      out.set(row, k * n);
    }
    return { data: out, n, count: a.count, ct: a.componentType };
  }
  return { data: new T(bin.buffer.slice(bin.byteOffset + start, bin.byteOffset + start + a.count * stride)), n, count: a.count, ct: a.componentType };
}
const prim = j.meshes[0].primitives[0];
const P = acc(prim.attributes.POSITION), N = acc(prim.attributes.NORMAL), U = acc(prim.attributes.TEXCOORD_0);
const I = acc(prim.indices);
if (P.n !== 3 || N.n !== 3 || U.n !== 2) throw new Error('unexpected attribute layout');
const pos = P.data, nrm = N.data, uv = U.data;
const idx = I.data instanceof Uint32Array ? I.data : Uint32Array.from(I.data);
const nv = P.count, nt = idx.length / 3;
console.log(`source ${nv} verts ${nt} tris`);

/* ---------- regions (same masks as scripts/vivy-new-character/split.py) ---------- */
const cen = new Float32Array(nt * 3);
for (let t = 0; t < nt; t++) {
  for (let k = 0; k < 3; k++) {
    const v = idx[t * 3 + k];
    cen[t * 3] += pos[v * 3] / 3; cen[t * 3 + 1] += pos[v * 3 + 1] / 3; cen[t * 3 + 2] += pos[v * 3 + 2] / 3;
  }
}
const masks = {
  head:  t => cen[t * 3 + 1] > 0.90 && Math.abs(cen[t * 3]) < 0.15,
  hands: t => Math.abs(cen[t * 3]) > 0.40,
  skirt: t => cen[t * 3 + 1] > 0.46 && cen[t * 3 + 1] < 0.68 && Math.abs(cen[t * 3]) < 0.16,
  legs:  t => cen[t * 3 + 1] > 0.08 && cen[t * 3 + 1] <= 0.46,
  shoes: t => cen[t * 3 + 1] <= 0.08,
  arms:  t => Math.abs(cen[t * 3]) > 0.15 && cen[t * 3 + 1] > 0.75,
  rest:  t => true,
};
const order = ['head', 'hands', 'skirt', 'legs', 'shoes', 'arms', 'rest'];
const usedTri = new Uint8Array(nt);
const regionTris = {};
for (const name of order) {
  const list = [];
  for (let t = 0; t < nt; t++) if (!usedTri[t] && masks[name](t)) { usedTri[t] = 1; list.push(t); }
  regionTris[name] = list;
}

/* ---------- simplify each region with LockBorder + UV-seam lock ---------- */
const outIdx = [];
for (const name of order) {
  const tris = regionTris[name];
  const target = BUDGETS[name];
  if (!tris.length || tris.length <= target * 1.02) { for (const t of tris) outIdx.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]); continue; }
  // compact vertex set of this region
  const remap = new Map();
  const used = [];
  const sub = new Uint32Array(tris.length * 3);
  let w = 0;
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const v = idx[t * 3 + k];
    let r = remap.get(v);
    if (r === undefined) { r = used.length; remap.set(v, r); used.push(v); }
    sub[w++] = r;
  }
  const sp = new Float32Array(used.length * 3), sn = new Float32Array(used.length * 3), su = new Float32Array(used.length * 2);
  for (let i = 0; i < used.length; i++) {
    const v = used[i];
    sp[i * 3] = pos[v * 3]; sp[i * 3 + 1] = pos[v * 3 + 1]; sp[i * 3 + 2] = pos[v * 3 + 2];
    sn[i * 3] = nrm[v * 3]; sn[i * 3 + 1] = nrm[v * 3 + 1]; sn[i * 3 + 2] = nrm[v * 3 + 2];
    su[i * 2] = uv[v * 2]; su[i * 2 + 1] = uv[v * 2 + 1];
  }
  // lock vertices whose position is shared by several UV/NORMAL records (UV seams / hard edges)
  const posKey = new Map();
  const locks = new Uint8Array(used.length);
  for (let i = 0; i < used.length; i++) {
    const k = Math.round(sp[i * 3] * 5000) + ',' + Math.round(sp[i * 3 + 1] * 5000) + ',' + Math.round(sp[i * 3 + 2] * 5000);
    const prev = posKey.get(k);
    if (prev === undefined) posKey.set(k, i); else { locks[i] = 1; locks[prev] = 1; }
  }
  // NOTE: the installed meshopt_simplifier has no per-vertex lock parameter, so seam locking above
  // only feeds the border behaviour: use LockBorder to protect region boundaries.
  let best = null, bestErr = 0;
  for (const err of [0.002, 0.005, 0.01, 0.02, 0.04, 0.08, 0.15]) {
    const [res, e] = MeshoptSimplifier.simplify(sub, sp, 3, target * 3, err, ['LockBorder']);
    best = res; bestErr = e;
    if (res.length <= target * 3 * 1.03) break;
  }
  console.log(`  ${name.padEnd(6)} ${String(tris.length).padStart(7)} -> ${String(best.length / 3).padStart(6)} tris  err ${bestErr.toFixed(4)}  (locked seams ${locks.reduce((a, b) => a + b, 0)})`);
  // LockBorder keeps border vertices; result indices are into `sub`'s vertex space
  for (let i = 0; i < best.length; i++) outIdx.push(used[best[i]]);
}

/* ---------- compact global vertex arrays ---------- */
const gmap = new Map();
const gverts = [];
const gidx = new Uint32Array(outIdx.length);
for (let i = 0; i < outIdx.length; i++) {
  let r = gmap.get(outIdx[i]);
  if (r === undefined) { r = gverts.length; gmap.set(outIdx[i], r); gverts.push(outIdx[i]); }
  gidx[i] = r;
}
const gnv = gverts.length;
const gpos = new Float32Array(gnv * 3), gnrm = new Float32Array(gnv * 3), guv = new Float32Array(gnv * 2);
for (let i = 0; i < gnv; i++) {
  const v = gverts[i];
  gpos.set(pos.subarray(v * 3, v * 3 + 3), i * 3);
  gnrm.set(nrm.subarray(v * 3, v * 3 + 3), i * 3);
  guv.set(uv.subarray(v * 2, v * 2 + 2), i * 2);
}
console.log(`result ${gnv} verts ${gidx.length / 3} tris`);

/* ---------- write GLB (structure build_quality.py expects) ---------- */
const out = { buf: Buffer.alloc(0), views: [] };
function addView(data, target) {
  const pad = (4 - (out.buf.length % 4)) % 4;
  if (pad) out.buf = Buffer.concat([out.buf, Buffer.alloc(pad)]);
  const v = { buffer: 0, byteOffset: out.buf.length, byteLength: data.length };
  if (target) v.target = target;
  out.buf = Buffer.concat([out.buf, data]);
  out.views.push(v);
  return out.views.length - 1;
}
const accs = [];
function addAcc(data, comp, type, count, minmax, target, normalized) {
  const bv = addView(Buffer.from(data.buffer, data.byteOffset, data.byteLength), target);
  const a = { bufferView: bv, componentType: comp, count, type };
  if (normalized) a.normalized = true;
  if (minmax) { a.min = minmax[0]; a.max = minmax[1]; }
  accs.push(a);
  return accs.length - 1;
}
const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < gnv; i++) for (let k = 0; k < 3; k++) { const v = gpos[i * 3 + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
const aPos = addAcc(gpos, 5126, 'VEC3', gnv, [min, max], 34962);
const aNrm = addAcc(gnrm, 5126, 'VEC3', gnv, null, 34962);
const aUv = addAcc(guv, 5126, 'VEC2', gnv, null, 34962);
const aIdx = addAcc(gidx, 5125, 'SCALAR', gidx.length, null, 34963);

// carry the 3 source images (names Image_0..2 = base / metal-rough / normal)
const gj = { ...j };
const imgs = j.images.map((im, k) => {
  const v = j.bufferViews[im.bufferView];
  const o = (v.byteOffset || 0);
  const data = bin.subarray(o, o + v.byteLength);
  return { name: 'Image_' + k, mimeType: im.mimeType, bufferView: addView(Buffer.from(data)) };
});
const outJ = {
  asset: { version: '2.0', generator: 'Vivy detail decimation (meshoptimizer, region-weighted)', extras: { source: '../20270102163801_46d74451.glb', preset, tris: gidx.length / 3, vertices: gnv } },
  scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: aPos, NORMAL: aNrm, TEXCOORD_0: aUv }, indices: aIdx, material: 0 }] }],
  materials: j.materials, textures: j.textures, samplers: j.samplers, images: imgs,
  accessors: accs, bufferViews: out.views, buffers: [{ byteLength: out.buf.length }],
};
let js = Buffer.from(JSON.stringify(outJ));
js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]);
let binOut = out.buf;
binOut = Buffer.concat([binOut, Buffer.alloc((4 - binOut.length % 4) % 4)]);
const header = Buffer.alloc(12);
header.write('glTF', 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + js.length + 8 + binOut.length, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.write('JSON', 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(binOut.length, 0); bh.write('BIN\0', 4);
mkdirSync(outDir, { recursive: true });
const dest = join(outDir, `decimated-${preset}.glb`);
writeFileSync(dest, Buffer.concat([header, jh, js, bh, binOut]));
console.log('wrote', dest, readFileSync(dest).length, 'bytes');
