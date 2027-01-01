// Leo 2027-01-01: wall texture key guardrail. WALL_STYLES texture
// keys (wallSystem.js) must match WALL_TEXTURE_DATA keys
// (client/src/assets/wall-textures-data.ts) exactly — the old
// underscore keys (wall_cream_panel) never matched the hyphenated
// data keys (wall-cream-panel), so walls silently loaded no texture.
// Also asserts the 7 catalogue wall styles and that wallTexture()
// in scene.ts reports a missing key instead of failing silently.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { WALL_STYLES } = await import(
  join(root, "client/src/office/wallSystem.js"));
const dataSrc = readFileSync(
  join(root, "client/src/assets/wall-textures-data.ts"), "utf8");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");

let failures = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`);
  if (!ok) failures++;
};

const EXPECTED = ["cream_panel", "mint_glass", "wood_slat",
  "cream_padded", "cream_brick", "oak_plank", "grey_microcement"];
check("7 wall styles", JSON.stringify(Object.keys(WALL_STYLES).sort())
  === JSON.stringify([...EXPECTED].sort()),
  Object.keys(WALL_STYLES).join(","));

const dataKeys = [...dataSrc.matchAll(/"([a-z0-9-]+)":\s*"data:image\//g)]
  .map((m) => m[1]);
check("7 texture data entries", dataKeys.length === 7, dataKeys.join(","));

for (const [style, def] of Object.entries(WALL_STYLES)) {
  check(`${style} texture key hyphenated`, !def.texture.includes("_"),
    def.texture);
  check(`${style} texture key exists in WALL_TEXTURE_DATA`,
    dataKeys.includes(def.texture), def.texture);
}
check("no orphan texture data keys",
  dataKeys.every((k) => Object.values(WALL_STYLES)
    .some((d) => d.texture === k)), dataKeys.join(","));
check("texture data are embedded data URIs",
  (dataSrc.match(/data:image\/(jpeg|png);base64,/g) || []).length === 7);
check("wallTexture reports missing texture key",
  scene.includes("wallTexture: no texture data for style")
  && scene.includes("console.error"));
check("every wall style has a catalogue label",
  EXPECTED.every((st) => new RegExp(`${st}:'[^']+牆'`).test(scene)));

if (failures) { console.error(`${failures} FAIL`); process.exit(1); }
console.log("ALL PASS");
