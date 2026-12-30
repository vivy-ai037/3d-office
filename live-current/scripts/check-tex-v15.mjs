// Deterministic guardrail for tex-v15 (Leo 2026-12-30: characters
// lost textures again). Locks: (1) all three GLBs carry a
// baseColorTexture + embedded images, and the CEO/COO embedded
// gzip+base64 decodes byte-identical to the .glb files; (2) the
// ImageBitmap->canvas swap only happens after sampled pixels
// prove the draw landed (blank canvas keeps the original);
// (3) character materials are locked opaque with map present,
// sRGB baseColor, opacity 1; (4) near-wall fade can never
// register/clone a character mesh; (5) the Vivy IndexedDB cache
// key is versioned (tex-v15) and old keys are pruned on write.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ": " + detail : ""}`);
  if (!ok) failures++;
}

// 1. GLB texture presence + embedded byte identity.
function glbJson(buf) {
  const len = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + len).toString("utf8"));
}
for (const [who, file] of [["ceo", "ceo-rigged.glb"],
  ["coo", "coo-rigged.glb"], ["vivy", "vivy.glb"]]) {
  const buf = readFileSync(join(root, "client/src/assets", file));
  const j = glbJson(buf);
  const mat = (j.materials || [])[0] || {};
  const pbr = mat.pbrMetallicRoughness || {};
  check(`${who} GLB has baseColorTexture`,
    !!(pbr.baseColorTexture && j.textures[pbr.baseColorTexture.index]));
  check(`${who} GLB has 3 embedded images`,
    (j.images || []).length === 3
    && j.images.every((i) => i.bufferView !== undefined));
  check(`${who} GLB material opaque (no alphaMode)`,
    !mat.alphaMode || mat.alphaMode === "OPAQUE");
}
for (const who of ["ceo", "coo"]) {
  const dataTs = readFileSync(
    join(root, `client/src/assets/${who}-rigged-data.ts`), "utf8");
  const declared = Number(dataTs.match(/BYTES\s*=\s*(\d+)/)[1]);
  const chunks = [...dataTs.matchAll(/"([A-Za-z0-9+/=]{100,})"/g)]
    .map((m) => m[1]);
  const raw = gunzipSync(Buffer.from(chunks.join(""), "base64"));
  const orig = readFileSync(join(root, `client/src/assets/${who}-rigged.glb`));
  check(`${who} embedded bytes == .glb file`,
    raw.equals(orig) && raw.length === declared,
    `${raw.length} bytes`);
}

// 2/3. Extract tex helpers and run them against stubs.
const start = src.indexOf("var TEX_SLOTS=");
const end = src.indexOf("function installCharacterGlb(who,gltf,look=who){");
if (start < 0 || end < 0 || end <= start)
  throw new Error("tex helpers not found in scene.ts");
const body = src.slice(start, end);

class FakeImageBitmap {
  constructor(w, h) { this.width = w; this.height = h; this.closed = false; }
  close() { this.closed = true; }
}
function makeEnv(pixel) {
  const events = [];
  const renderer = {
    capabilities: { getMaxAnisotropy: () => 8 },
    initTexture: (tex) => events.push(`init:${tex.name}`),
    domElement: { addEventListener: () => {} },
  };
  const document = {
    createElement: () => ({
      tagName: "CANVAS", width: 0, height: 0,
      getContext: () => ({
        drawImage: () => events.push("draw"),
        getImageData: () => ({ data: pixel }),
      }),
    }),
    addEventListener: () => {},
  };
  const window = { addEventListener: () => {} };
  const THREE = { LinearFilter: 1006, SRGBColorSpace: "srgb",
    NoColorSpace: "" };
  const fn = new Function(
    "THREE", "renderer", "document", "window", "ImageBitmap",
    `${body}\nreturn { prepareCharacterTextures, lockCharacterMaterials,
      canvasHasPixels, charTexRegistry, reuploadCharacterTextures };`,
  )(THREE, renderer, document, window, FakeImageBitmap);
  return { ...fn, events };
}
function fakeTexture(name, image, events) {
  const tex = { name, isTexture: true, image, generateMipmaps: true,
    minFilter: 1008, magFilter: 1006, anisotropy: 1, flipY: true,
    colorSpace: "", dispose() { events.push(`dispose:${name}`); } };
  let nu = false;
  Object.defineProperty(tex, "needsUpdate", {
    get: () => nu, set: (v) => { nu = v; },
  });
  return tex;
}
function fakeModel(material) {
  const mesh = { isMesh: true, material };
  return { traverse: (cb) => cb(mesh) };
}

// Blank canvas draw: original bitmap kept, never closed/swapped.
{
  const env = makeEnv([255, 255, 255, 255]);
  const bitmap = new FakeImageBitmap(1024, 1024);
  const map = fakeTexture("map", bitmap, env.events);
  const material = { map, opacity: 0.4, transparent: true,
    depthWrite: false, needsUpdate: false };
  const info = await env.prepareCharacterTextures(fakeModel(material), "ceo");
  check("blank canvas keeps original bitmap",
    map.image === bitmap && !bitmap.closed, info.kinds.join(","));
  check("material locked opaque", material.opacity === 1
    && material.transparent === false && material.depthWrite === true);
  check("map colorSpace locked sRGB", map.colorSpace === "srgb");
  check("texInfo reports map+lock", info.withMap === 1 && info.locked === 1);
  check("registry holds ceo textures",
    env.charTexRegistry.ceo.textures.length === 1);
  check("reupload heals registered character",
    env.reuploadCharacterTextures("ceo") === 1
    && env.events.includes("init:map"));
}
// Real pixels: canvas swap + bitmap close as before.
{
  const env = makeEnv([120, 80, 60, 255]);
  const bitmap = new FakeImageBitmap(1024, 1024);
  const map = fakeTexture("map", bitmap, env.events);
  const info = await env.prepareCharacterTextures(
    fakeModel({ map, opacity: 1, transparent: false,
      depthWrite: true, needsUpdate: false }), "coo");
  check("real pixels swap to canvas + close bitmap",
    map.image.tagName === "CANVAS" && bitmap.closed,
    info.kinds.join(","));
}
// Map-less material is reported, not rewritten.
{
  const env = makeEnv([0, 0, 0, 255]);
  const m = { opacity: 0.5, transparent: true };
  const lock = env.lockCharacterMaterials([m]);
  check("map-less material skipped untouched",
    lock.skipped === 1 && m.opacity === 0.5);
}

// 4/5. Source wiring: near-wall character guard, versioned cache
// key + prune, re-upload triggers, tex-v15 hash/report.
check("near-wall register excludes bmChar ancestors",
  src.includes("anc.userData.bmChar") && src.includes("a2.userData.bmChar"));
check("character roots carry bmChar tag",
  (src.match(/userData\.bmChar=true/g) || []).length === 3);
check("Vivy cache key versioned tex-v15",
  src.includes("var VIVY_GLB_CACHE_KEY='vivy:tex-v15:'+VIVY_GLB_SHA256;"));
check("old vivy cache keys pruned on write",
  src.includes("k.indexOf('vivy:')===0"));
check("build hash tex-v15", src.includes("'tex-v15-embedded|'"));
check("re-upload on visibility/focus/context-restore",
  src.includes("visibilitychange") && src.includes("webglcontextrestored")
  && src.includes("reuploadCharacterTextures(null)"));
check("delayed re-uploads 700ms + 2500ms",
  src.includes("},700);") && src.includes("},2500);"));
check("no old-model fallback reintroduced",
  !/fallback.*(owl|maneki|vroid)/i.test(src));

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("tex-v15 texture guardrail checks: all pass");
