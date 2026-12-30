// Deterministic check for tex-v14 GLB URL resolution (tex-v11
// absolute URLs + tex-v14 ?v=<build hash> cache-bust on every candidate): extracts
// characterGlbCandidates from scene.ts and runs it against stubbed
// page environments, including Leo's sandboxed iframe (opaque
// document base) where fetch('./assets/*.glb') threw
// "Failed to parse URL". Every candidate must be absolute http(s);
// the first must point at the real asset location.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
const start = src.indexOf("function characterGlbCandidates(asset){");
if (start < 0) throw new Error("characterGlbCandidates not found in scene.ts");
let depth = 0, end = -1;
for (let i = src.indexOf("{", start); i < src.length; i++) {
  if (src[i] === "{") depth++;
  else if (src[i] === "}" && --depth === 0) { end = i + 1; break; }
}
if (end < 0) throw new Error("unterminated characterGlbCandidates");
const body = src.slice(start, end)
  .replace("if(import.meta&&import.meta.url)scriptBases.push(import.meta.url);",
           "if(__metaUrl)scriptBases.push(__metaUrl);");

function run(env, asset) {
  const fn = new Function(
    "window", "document", "performance", "__metaUrl", "TEX_BUILD_HASH",
    `${body}\nreturn characterGlbCandidates;`,
  )(env.window, env.document, env.performance, env.metaUrl, "testhash");
  return fn(asset);
}
const env = ({ href, baseURI = "about:srcdoc", referrer = "",
               metaUrl = "", scripts = [], resources = [] }) => ({
  window: { location: { href } },
  document: {
    baseURI, referrer, currentScript: null,
    scripts: scripts.map((s) => ({ src: s })),
  },
  performance: { getEntriesByType: () => resources },
  metaUrl,
});

const ASSET = "./assets/ceo-rigged-tnwyh8dr.glb";
let failures = 0;
function check(name, got, wantFirst) {
  const okFirst = wantFirst === null ? got.length === 0 : got[0] === wantFirst;
  const okAbs = got.every((u) => /^https?:\/\//.test(u) && !u.includes("/./") && u.includes("v=testhash"));
  const okNoCred = got.every((u) => !u.includes("viewer_assertion") && !u.includes("SECRET"));
  const ok = okFirst && okAbs && okNoCred;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: first=${got[0] ?? "(none)"} candidates=${got.length}`);
  if (!ok) { failures++; console.log("  all:", got); }
}

// Leo's device: real page URL, opaque document base, inline module.
check("sandboxed iframe, opaque base",
  run(env({ href: "https://gateway.example/spaces/v2/3d-office-live-leo/?viewer_assertion=SECRET",
            metaUrl: "about:srcdoc" }), ASSET),
  "https://gateway.example/spaces/v2/3d-office-live-leo/assets/ceo-rigged-tnwyh8dr.glb?v=testhash");

// Audit daemon: page + external bundle script in assets/.
check("audit daemon",
  run(env({ href: "http://localhost:9/spaces/v2/3d-office-live-leo/",
            baseURI: "http://localhost:9/spaces/v2/3d-office-live-leo/",
            metaUrl: "http://localhost:9/spaces/v2/3d-office-live-leo/assets/index-abc.js",
            scripts: ["http://localhost:9/spaces/v2/3d-office-live-leo/assets/index-abc.js"] }), ASSET),
  "http://localhost:9/spaces/v2/3d-office-live-leo/assets/ceo-rigged-tnwyh8dr.glb?v=testhash");

// Page URL opaque, only the module URL is real: sibling resolution.
check("script-base only",
  run(env({ href: "about:srcdoc",
            metaUrl: "https://h.example/spaces/slug/assets/index-abc.js" }), ASSET),
  "https://h.example/spaces/slug/assets/ceo-rigged-tnwyh8dr.glb?v=testhash");

// Blob page URL, script resource entry carries the real base.
check("blob page, resource entry",
  run(env({ href: "blob:https://h.example/1234-uuid", baseURI: "blob:https://h.example/1234-uuid",
            resources: [{ initiatorType: "script",
                          name: "https://h.example/spaces/slug/assets/index-abc.js" }] }), ASSET),
  "https://h.example/spaces/slug/assets/ceo-rigged-tnwyh8dr.glb?v=testhash");

// Everything opaque: no candidate, never a relative URL to fetch.
check("all opaque -> empty (error path)",
  run(env({ href: "about:srcdoc", metaUrl: "about:srcdoc" }), ASSET),
  null);

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("ok GLB URL resolution: all candidates absolute http(s) with ?v= cache-bust");
