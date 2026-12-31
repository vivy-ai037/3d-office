// Deterministic check for tex-v14 Chromium texture-upload hardening
// (Leo: tablet textured, desktop Chrome/Brave white): extracts the
// tex-v14 helpers from scene.ts and runs them against stubbed
// THREE/renderer/document/ImageBitmap. Asserts: ImageBitmap images
// are redrawn to canvas (orientation baked in), HTMLImageElement
// decode is awaited before upload, every texture gets
// generateMipmaps=false + LinearFilter min/mag + anisotropy capped
// at 8 + flipY=false + dispose() before needsUpdate + initTexture,
// and one delayed re-upload fires at 700ms.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
const start = src.indexOf("var TEX_SLOTS=");
const end = src.indexOf("function installCharacterGlb(who,gltf,look=who){");
if (start < 0 || end < 0 || end <= start)
  throw new Error("tex-v14 helpers not found in scene.ts");
const body = src.slice(start, end);

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ": " + detail : ""}`);
  if (!ok) failures++;
}

class FakeImageBitmap {
  constructor(w, h) { this.width = w; this.height = h; this.closed = false; }
  close() { this.closed = true; }
}

function makeEnv(maxAnisotropy) {
  const events = [];
  const renderer = {
    capabilities: { getMaxAnisotropy: () => maxAnisotropy },
    initTexture: (tex) => events.push(`init:${tex.name}`),
    domElement: { addEventListener: () => {} },
  };
  const document = {
    createElement: (tag) => {
      if (tag !== "canvas") throw new Error("unexpected " + tag);
      return {
        tagName: "CANVAS", width: 0, height: 0,
        getContext: () => ({ drawImage: (img) => events.push(`draw:${img.width}x${img.height}`) }),
      };
    },
    addEventListener: () => {},
  };
  const window = { addEventListener: () => {} };
  const THREE = { LinearFilter: 1006 };
  const fn = new Function(
    "THREE", "renderer", "document", "window", "ImageBitmap",
    `${body}\nreturn { prepareCharacterTextures, forceCharacterTextureUpload };`,
  )(THREE, renderer, document, window, FakeImageBitmap);
  return { ...fn, events };
}

function fakeTexture(name, image, events) {
  const tex = {
    name, isTexture: true, image,
    generateMipmaps: true, minFilter: 1008, magFilter: 1006,
    anisotropy: 1, flipY: true, disposeCount: 0,
    dispose() { this.disposeCount++; events.push(`dispose:${name}`); },
  };
  let needsUpdate = false;
  Object.defineProperty(tex, "needsUpdate", {
    get: () => needsUpdate,
    set: (v) => { needsUpdate = v; if (v) events.push(`needsUpdate:${name}`); },
  });
  return tex;
}

function fakeModel(material) {
  const mesh = { isMesh: true, material };
  return { traverse: (cb) => cb(mesh) };
}

// 1. ImageBitmap path (desktop Chromium GLTFLoader): bitmap -> canvas,
//    params hardened, dispose before needsUpdate before initTexture.
{
  const env = makeEnv(16);
  const bitmap = new FakeImageBitmap(1024, 1024);
  const map = fakeTexture("map", bitmap, env.events);
  const normal = fakeTexture("normal", new FakeImageBitmap(1024, 1024), env.events);
  const material = { map, normalMap: normal, needsUpdate: false };
  const info = await env.prepareCharacterTextures(fakeModel(material));
  check("bitmap redrawn to canvas", map.image.tagName === "CANVAS" && bitmap.closed,
    `kinds=${info.kinds.join(",")}`);
  check("texture count", info.count === 2);
  check("generateMipmaps=false", map.generateMipmaps === false && normal.generateMipmaps === false);
  check("minFilter=LinearFilter", map.minFilter === 1006 && normal.minFilter === 1006);
  check("anisotropy capped at 8", map.anisotropy === 8, `anisotropy=${map.anisotropy}`);
  check("flipY=false", map.flipY === false);
  check("material needsUpdate", material.needsUpdate === true);
  const order = env.events.filter((e) => e.endsWith(":map"));
  check("dispose -> needsUpdate -> init order",
    JSON.stringify(order) === JSON.stringify(["dispose:map", "needsUpdate:map", "init:map"]),
    order.join(" "));
  // Delayed re-upload at 700ms.
  await new Promise((r) => setTimeout(r, 800));
  check("delayed re-upload fired", map.disposeCount === 2 && normal.disposeCount === 2,
    `disposeCount=${map.disposeCount}`);
}

// 2. HTMLImageElement path: decode awaited before any upload;
//    anisotropy follows a lower device cap.
{
  const env = makeEnv(2);
  let resolveDecode;
  const img = {
    tagName: "IMG", width: 1024, height: 1024,
    decode: () => new Promise((r) => { resolveDecode = r; }),
  };
  const map = fakeTexture("map", img, env.events);
  const pending = env.prepareCharacterTextures(fakeModel({ map }));
  await new Promise((r) => setTimeout(r, 50));
  check("no upload before decode completes", env.events.length === 0,
    env.events.join(" ") || "(none)");
  resolveDecode();
  const info = await pending;
  check("upload after decode", map.disposeCount === 1 && info.kinds[0] === "img");
  check("anisotropy follows device cap 2", map.anisotropy === 2);
}

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("tex-v14 texture-upload checks: all pass");
