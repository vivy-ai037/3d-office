// Deterministic check: near-wall opacity follows camera distance
// (Leo 2026-12-31: near 20%, mid 50%, far 100%).
// Copy to scripts/ in the Live source tree, then run with node.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ": " + detail : ""}`);
  if (!ok) failures++;
}

// Extract and evaluate the pure anchor function.
const start = src.indexOf("function nearWallDistanceOpacity(dist){");
if (start < 0) throw new Error("nearWallDistanceOpacity not found");
let depth = 0, end = -1;
for (let i = src.indexOf("{", start); i < src.length; i++) {
  if (src[i] === "{") depth++;
  else if (src[i] === "}" && --depth === 0) { end = i; break; }
}
const fn = eval(`(${src.slice(start, end + 1)})`);
const near = (a, b) => Math.abs(a - b) < 1e-9;

check("near anchor <=12m is 20%", near(fn(4.5), 0.20) && near(fn(12), 0.20));
check("mid anchor 20m is 50%", near(fn(20), 0.50));
check("far anchor >=32m is 100%", near(fn(32), 1) && near(fn(80), 1));
check("between near/mid interpolates", fn(16) > 0.20 && fn(16) < 0.50,
  `16m=${fn(16).toFixed(3)}`);
check("between mid/far interpolates", fn(26) > 0.50 && fn(26) < 1,
  `26m=${fn(26).toFixed(3)}`);
let mono = true, prev = -1;
for (let d = 4.5; d <= 80; d += 0.5) {
  const v = fn(d);
  if (v < prev - 1e-12 || v < 0.20 || v > 1) mono = false;
  prev = v;
}
check("monotonic and clamped 20%-100%", mono);
check("updateNearWalls uses camera distance",
  src.includes("nearWallDistanceOpacity(\n    camera.position.distanceTo(controls.target))"));
check("fade target uses distance opacity",
  src.includes("var target=1-(1-distOpacity)*t;"));
check("top-down plan stays solid",
  src.includes("if(typeof bmTopDown!=='undefined'&&bmTopDown)target=1;"));
check("build-selected piece stays solid",
  src.includes("&&(u.id===bmSelectedId||u.ownerId===bmSelectedId)"));
check("debug exposes distance + opacity",
  src.includes("cameraDistance:") && src.includes("distanceOpacity:"));

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("near-wall distance opacity checks: all pass");
