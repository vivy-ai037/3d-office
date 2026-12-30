// Deterministic startup-budget guardrail (2026-12-30 freeze fix).
//
// The "space broken / 180s timeout" report traced to startup work
// saturating the main thread: three GLBs decoding+parsing
// concurrently, Vivy's ~36M-char base64 joined + atob'd + looped
// in one synchronous block, and the loader waiting for all three
// characters before revealing the scene. This check fails if any
// of those patterns come back:
//
//   1. GLB decode is sliced with a main-thread yield per slice
//      (no whole-string join/atob of the embedded payload).
//   2. Characters load strictly sequentially (awaited one at a
//      time, Vivy last), never three concurrent startup calls.
//   3. The loader hides on layout + first frame, not on all
//      characters settling; its timeout shows an error + reload
//      button instead of a silent infinite spinner.
//   4. Catalogue thumbnails render lazily from build-mode entry
//      only (one per tick), never during startup.
//
// Run: node scripts/check-startup-budget.mjs
import { readFileSync } from "node:fs";

const scene = readFileSync(
  new URL("../client/src/office/scene.ts", import.meta.url), "utf8");
const app = readFileSync(
  new URL("../client/src/App.tsx", import.meta.url), "utf8");
const markup = readFileSync(
  new URL("../client/src/office/markup.ts", import.meta.url), "utf8");

let failures = 0;
function check(name, cond, detail = "") {
  console.log(`${cond ? "ok" : "FAIL"} ${name} ${detail}`);
  if (!cond) failures++;
}

// 1. Sliced decode with yields; no whole-payload join/atob.
const decodeStart = scene.indexOf("async function decodeEmbeddedGlbBytes");
const decodeEnd = scene.indexOf("function loadCharacterGlb", decodeStart);
const decode = decodeStart >= 0 && decodeEnd > decodeStart
  ? scene.slice(decodeStart, decodeEnd) : "";
check("decode: decodeEmbeddedGlbBytes is async + sliced",
  decode.length > 0 && /SLICE\s*=\s*1048576/.test(decode));
check("decode: yields main thread between slices",
  decode.includes("await yieldMainThread()"));
check("decode: no whole-payload join",
  !/b64Chunks\.join\(/.test(scene));
check("decode: atob only on a slice, never the whole payload",
  !/atob\(b64\)/.test(scene) && decode.includes("atob(slice)"));
check("decode: loader shows real decode progress",
  decode.includes("解碼緊") && decode.includes("decodedChars/totalChars"));

// 2. Sequential character loading, Vivy last.
check("chars: sequential loader awaits each character",
  /async function loadCharactersSequentially/.test(scene)
  && scene.includes("await loadCharacterGlb(who,isRetry)"));
check("chars: order is ceo, coo, vivy (28MB model last)",
  scene.includes("['ceo','coo','vivy'][i]"));
check("chars: no concurrent startup load calls",
  !/loadCharacterGlb\('ceo',false\);\s*\nloadCharacterGlb\('coo',false\)/
    .test(scene)
  && scene.includes("loadCharactersSequentially(false);"));

// 3. Loader gating + timeout error/reload.
check("loader: scene marked on first frame drawn",
  scene.includes("firstFrameDrawn=true")
  && /mark\('scene'\)/.test(scene.slice(
    scene.indexOf("firstFrameDrawn=true"),
    scene.indexOf("firstFrameDrawn=true") + 200)));
check("loader: charSettled does not gate the loader",
  !/function charSettled\(\)\{[^}]*mark\('scene'\)/.test(scene));
check("loader: timeout shows stage error + reload button",
  app.includes("loaderReload") && app.includes("載入逾時")
  && markup.includes("loaderReload"));
check("loader: no silent auto-hide timeout",
  !/setTimeout\(\(\) => loader\.hide\(\), 12_000\)/.test(app));

// 4. Catalogue thumbnails lazy, build-mode only.
const thumbCalls = [...scene.matchAll(/bmEnsureThumbs\(\)/g)].length;
check("catalog: bmEnsureThumbs has exactly one call site",
  thumbCalls === 2, // definition + the build-mode entry call
  `occurrences=${thumbCalls}`);
const thumbCallAt = scene.lastIndexOf("bmEnsureThumbs();");
const buildOpenAt = scene.lastIndexOf("if(open){", thumbCallAt);
check("catalog: thumbnails start on build-mode open, not startup",
  buildOpenAt >= 0 && thumbCallAt - buildOpenAt < 800,
  `call@${thumbCallAt} open@${buildOpenAt}`);
check("catalog: thumbnails render one per tick",
  /one thumbnail per tick/.test(scene)
  && scene.includes("setTimeout(next,0)"));

// 5. Adaptive render quality for slow GPUs / software WebGL.
check("render: adaptive quality steps pixel ratio down when slow",
  scene.includes("function adaptRenderQuality")
  && scene.includes("QUALITY_RATIO_CAPS")
  && scene.includes("adaptRenderQuality(performance.now()-frameStart)"));
check("render: shadow refresh cadence adapts with quality step",
  scene.includes("frameCount++%shadowEvery"));

if (failures) {
  console.log(`${failures} startup-budget failure(s)`);
  process.exit(1);
}
console.log("all startup-budget checks passed");
