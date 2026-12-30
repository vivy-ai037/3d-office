// Deterministic Vivy GLB load check (2026-12-30): locks the measured
// CEO/COO/Vivy GLB facts (bytes, gzip, base64 chars, slice count,
// texture size/format, vertices/triangles) against the real asset
// files, and locks the load-speed path: capped-concurrency slice
// fetch with ordered assembly, prefetch beside CEO/COO, SHA-256-keyed
// IndexedDB cache with verified read + fetch fallback + stale prune,
// sequential parse/install, and skin-weight fast path identical to
// the reference implementation on every vertex. Vivy textures are
// 1024 JPEG like CEO/COO (owner decision 2026-12-30); the 4096
// original must stay byte-identical in backups/ (never bundled)
// with geometry identical to the shipped GLB.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}
const read = (p) => readFileSync(new URL("../" + p, import.meta.url));
const readText = (p) => read(p).toString("utf8");

// Measured 2026-12-30 (node script over the shipped files).
const EXPECTED = {
  ceo: { bytes: 3305692, gzip: 2351457, b64: 3135276, verts: 33867,
    tris: 50000, meshes: 1, skins: 1, animations: 4,
    sha256: "aa35b7481dbf589d15f9891ad7f958d9311518ddda0a061eca33f4e6fad79cd7",
    images: [["image/jpeg", 78805, "1024x1024"],
      ["image/jpeg", 200187, "1024x1024"],
      ["image/jpeg", 116468, "1024x1024"]] },
  coo: { bytes: 3311340, gzip: 2284003, b64: 3045340, verts: 34800,
    tris: 49832, meshes: 1, skins: 1, animations: 4,
    sha256: "da926ed447bc36184b5553a7b99aed675831b56237c9a1d80cab3c37989362da",
    images: [["image/jpeg", 85350, "1024x1024"],
      ["image/jpeg", 202183, "1024x1024"],
      ["image/jpeg", 43543, "1024x1024"]] },
  vivy: { bytes: 1822340, gzip: 1383044, b64: 1844060, verts: 36972,
    tris: 50014, meshes: 1, skins: 0, animations: 0,
    sha256: "2160856b7e8bea13df853a3e7df4d358ef4f5349efd3585c4b8637add257b689",
    images: [["image/jpeg", 74527, "1024x1024"],
      ["image/jpeg", 202516, "1024x1024"],
      ["image/jpeg", 60147, "1024x1024"]] },
};
const FILES = {
  ceo: ["client/src/assets/ceo-rigged.glb",
    ["client/src/assets/ceo-rigged-data.ts"]],
  coo: ["client/src/assets/coo-rigged.glb",
    ["client/src/assets/coo-rigged-data.ts"]],
  vivy: ["client/src/assets/vivy.glb",
    ["server/src/assets/vivy-data-0.ts"]],
};

function parseGlb(buf) {
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  const binOff = 20 + jsonLen;
  const bin = buf.subarray(binOff + 8, binOff + 8 + buf.readUInt32LE(binOff));
  let verts = 0, tris = 0;
  for (const mesh of json.meshes || []) for (const p of mesh.primitives) {
    verts += json.accessors[p.attributes.POSITION].count;
    tris += (p.indices !== undefined
      ? json.accessors[p.indices].count
      : json.accessors[p.attributes.POSITION].count) / 3;
  }
  const images = (json.images || []).map((img) => {
    const bv = json.bufferViews[img.bufferView];
    const data = bin.subarray(bv.byteOffset || 0,
      (bv.byteOffset || 0) + bv.byteLength);
    let dim = "?";
    if (img.mimeType === "image/png")
      dim = data.readUInt32BE(16) + "x" + data.readUInt32BE(20);
    else if (img.mimeType === "image/jpeg") {
      let i = 2;
      while (i < data.length - 9) {
        if (data[i] !== 0xff) { i++; continue; }
        const m = data[i + 1];
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
          dim = data.readUInt16BE(i + 7) + "x" + data.readUInt16BE(i + 5);
          break;
        }
        i += 2 + data.readUInt16BE(i + 2);
      }
    }
    return [img.mimeType, bv.byteLength, dim];
  });
  return { json, verts, tris: Math.round(tris), images };
}

for (const who of ["ceo", "coo", "vivy"]) {
  const exp = EXPECTED[who];
  const [glbPath, dataPaths] = FILES[who];
  const buf = read(glbPath);
  const { json, verts, tris, images } = parseGlb(buf);
  check(`${who} GLB bytes/sha256`, buf.length === exp.bytes
    && createHash("sha256").update(buf).digest("hex") === exp.sha256,
    `${buf.length} bytes`);
  check(`${who} geometry`, verts === exp.verts && tris === exp.tris
    && (json.meshes || []).length === exp.meshes
    && (json.skins || []).length === exp.skins
    && (json.animations || []).length === exp.animations,
    `${verts} verts ${tris} tris`);
  check(`${who} textures`, JSON.stringify(images) === JSON.stringify(exp.images),
    images.map((i) => `${i[2]} ${i[0]} ${i[1]}B`).join(", "));
  let b64 = "";
  for (const p of dataPaths)
    for (const m of readText(p).matchAll(/"([A-Za-z0-9+/=]{100,})"/g))
      b64 += m[1];
  const gz = Buffer.from(b64, "base64");
  const raw = gunzipSync(gz);
  check(`${who} embedded gzip+base64 identical to GLB`,
    b64.length === exp.b64 && gz.length === exp.gzip
    && raw.length === exp.bytes
    && createHash("sha256").update(raw).digest("hex") === exp.sha256,
    `${b64.length} b64 chars, gzip ${gz.length} bytes`);
}

// --- 4096 original backup: present, untouched, geometry identical ---
{
  const backup = read("backups/vivy-original-4096.glb");
  check("4096 original backup untouched in backups/",
    backup.length === 28783868
    && createHash("sha256").update(backup).digest("hex")
      === "bfee6b623b7d0b84526f0e213e062c65f09069fa3c21e8cd4ceb3e5053ea3071",
    `${backup.length} bytes`);
  const binOf = (buf) => {
    const jl = buf.readUInt32LE(12);
    return { json: JSON.parse(buf.subarray(20, 20 + jl).toString("utf8")),
      bin: buf.subarray(20 + jl + 8,
        20 + jl + 8 + buf.readUInt32LE(20 + jl)) };
  };
  const orig = binOf(backup), now = binOf(read(FILES.vivy[0]));
  const viewBytes = ({ json, bin }, i) => {
    const bv = json.bufferViews[i];
    return bin.subarray(bv.byteOffset || 0,
      (bv.byteOffset || 0) + bv.byteLength);
  };
  check("geometry bufferViews byte-identical to 4096 original",
    [0, 1, 2, 3].every((i) => viewBytes(orig, i).equals(viewBytes(now, i))));
  check("nodes/meshes/materials/accessors unchanged vs original",
    ["nodes", "meshes", "materials", "accessors", "textures", "samplers"]
      .every((k) => JSON.stringify(orig.json[k])
        === JSON.stringify(now.json[k])));
  const actionsText = readText("server/src/actions.ts");
  const sceneText = readText("client/src/office/scene.ts");
  check("backup never imported into client/server bundle",
    !/from\s+["'][^"']*backups\//.test(actionsText)
    && !/from\s+["'][^"']*backups\//.test(sceneText)
    && !actionsText.includes("vivy-original"));
}

// --- Vivy slice transport ---
const CHUNK = 6_000_000;
const sliceCount = Math.ceil(EXPECTED.vivy.b64 / CHUNK);
check("vivy slice count/sizes", sliceCount === 1
  && EXPECTED.vivy.b64 === 1844060,
  `1 slice of ${EXPECTED.vivy.b64} chars (was 7 slices / 36040684)`);
const actions = readText("server/src/actions.ts");
check("server slice size locked", actions.includes("const VIVY_GLB_CHUNK = 6_000_000;"));
const app = readText("client/src/App.tsx");
check("client slice count constant matches measured",
  app.includes(`const VIVY_GLB_CHUNK_COUNT = ${sliceCount};`));
check("client fetch concurrency capped at 3",
  app.includes("const VIVY_GLB_FETCH_CONCURRENCY = 3;")
  && app.includes("Array.from(\n          { length: VIVY_GLB_FETCH_CONCURRENCY }"));
check("client ordered assembly + server total wins + retry",
  app.includes("chunks[r.index] = r.chunk;")
  && app.includes("if (r.total > total) total = r.total;")
  && (app.match(/api\.getVivyGlbChunk\(\{ index \}\)/g) || []).length === 2);
check("client incomplete slices rejected, failure not cached",
  app.includes("Vivy GLB slices incomplete")
  && app.includes("vivyGlbPromise.catch(() => { vivyGlbPromise = null; });"));

// --- Scene: prefetch + cache + sequential parse ---
const scene = readText("client/src/office/scene.ts");
check("cache key is tex-v15 + GLB sha256 (versioned, no stale model)",
  scene.includes("var VIVY_GLB_CACHE_KEY='vivy:tex-v15:'+VIVY_GLB_SHA256;")
  && scene.includes("'" + EXPECTED.vivy.sha256 + "'"));
check("cache read verified, mismatch deletes + falls back to fetch",
  scene.includes("return verifyVivyBuffer(cached).catch(function(){")
  && scene.includes("vivyCacheDelete();")
  && scene.includes("return fetchAndDecodeVivy(entry);"));
check("cache write prunes stale vivy keys",
  scene.includes("k.indexOf('vivy:')===0")
  && scene.includes("k!==VIVY_GLB_CACHE_KEY)store.delete(k);"));
check("cache failures fall back (unavailable/quota never blocks load)",
  scene.includes("if(typeof indexedDB==='undefined')return resolve(null);")
  && scene.includes("req.onerror=function(){resolve(null);};"));
check("prefetch starts beside CEO/COO, parse order unchanged",
  scene.includes("loadVivyGlbBuffer().catch(function(){});")
  && scene.includes("['ceo','coo','vivy'][i]")
  && scene.includes("if(who==='vivy'&&!isRetry)await waitForIdle();"));
check("prefetch decode quiet (does not overwrite CEO/COO loader text)",
  scene.includes("decodeEmbeddedGlbBytes('vivy',entry,b64Chunks,true)")
  && scene.includes("if(!quiet&&window.__officeLoader"));
check("failed buffer load not cached for retry",
  scene.includes("vivyGlbBufferPromise.catch(function(){"));

// --- Skin-weight fast path identical to reference, every vertex ---
const start = scene.indexOf("var VIVY_BONE_DEFS=");
const end = scene.indexOf("/* Bone pose for one frame.");
const code = scene.slice(start, end);
const { vivyJointPositions, vivySkinWeights, vivySkinContext,
  vivySkinWeightsFast } = new Function(
  code + "; return {vivyJointPositions, vivySkinWeights,"
    + " vivySkinContext, vivySkinWeightsFast};")();
const glb = read(FILES.vivy[0]);
const jsonLen = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8"));
const binOff = 20 + jsonLen + 8;
const prim = gltf.meshes[0].primitives[0];
const acc = gltf.accessors[prim.attributes.POSITION];
const bv = gltf.bufferViews[acc.bufferView];
const posOff = binOff + (bv.byteOffset || 0) + (acc.byteOffset || 0);
const pos = new Float32Array(glb.buffer, glb.byteOffset + posOff, acc.count * 3);
const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
for (let i = 0; i < acc.count; i++) for (let k = 0; k < 3; k++) {
  const v = pos[i * 3 + k];
  if (v < min[k]) min[k] = v;
  if (v > max[k]) max[k] = v;
}
const bounds = { minX: min[0], maxX: max[0], minY: min[1], maxY: max[1],
  minZ: min[2], maxZ: max[2] };
const joints = vivyJointPositions(bounds);
const ctx = vivySkinContext(joints, bounds);
let mismatch = 0;
let t0 = performance.now();
for (let i = 0; i < acc.count; i++) {
  const a = vivySkinWeights(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2],
    joints, bounds);
  const b = vivySkinWeightsFast(ctx, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  if (a.length !== b.length
    || a.some((p, k) => p[0] !== b[k][0] || Math.abs(p[1] - b[k][1]) > 1e-12))
    mismatch++;
}
const bothMs = performance.now() - t0;
t0 = performance.now();
for (let i = 0; i < acc.count; i++)
  vivySkinWeightsFast(ctx, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
const fastMs = performance.now() - t0;
t0 = performance.now();
for (let i = 0; i < acc.count; i++)
  vivySkinWeights(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], joints, bounds);
const refMs = performance.now() - t0;
check("skin-weight fast path identical on every vertex", mismatch === 0,
  `${acc.count} verts, ref ${refMs.toFixed(0)}ms vs fast ${fastMs.toFixed(0)}ms (node, both+compare ${bothMs.toFixed(0)}ms)`);
check("rig uses fast path", scene.includes("vivySkinWeightsFast(skinCtx,"));

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("ok Vivy GLB measured facts + load-speed path locked");
