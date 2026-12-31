// Deterministic check: entering/exiting build mode must not reset
// the camera (Leo 2026-12-31). Explicit moves stay: reset button,
// room buttons, top-down toggle, F focus.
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

// Extract bmSetOpen body by brace matching.
const start = src.indexOf("function bmSetOpen(open){");
if (start < 0) throw new Error("bmSetOpen not found");
let depth = 0, end = -1;
for (let i = src.indexOf("{", start); i < src.length; i++) {
  if (src[i] === "{") depth++;
  else if (src[i] === "}" && --depth === 0) { end = i; break; }
}
const body = src.slice(start, end + 1);

check("enter/exit starts no camera animation", !body.includes("camAnim="));
check("enter/exit does not fly to panorama", !body.includes("flyTo("));
check("enter/exit does not set camera position",
  !/camera\.position\.(set|copy)/.test(body));
check("enter/exit does not set controls target",
  !/controls\.target\.(set|copy)/.test(body));
check("exit does not clamp zoomed-out camera",
  body.includes("controls.maxDistance=Math.max(80,"));
check("exit from plan view restores pre-plan camera",
  body.includes("if(bmTopDown)bmSetTopDown(false);")
  && src.includes("toP:bmPrePlanCam.pos.clone()"));
check("explicit reset still available",
  src.includes("function resetView()"));
check("explicit top-down toggle still available",
  src.includes("bmSetTopDown(!bmTopDown)"));
check("explicit F focus still available",
  src.includes("key==='f'){bmFocusSelected()"));

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("build camera preserve checks: all pass");
