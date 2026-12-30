// Legacy guard, inverted 2026-12-30: Vivy must NOT be animated by
// whole-model procedural lean any more. Her real 19-bone skeleton
// is verified by scripts/check-vivy-skeleton.mjs; this script keeps
// the old filename honest by asserting the procedural path is gone
// and she remains a full third actor.
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../client/src/office/scene.ts", import.meta.url), "utf8");
let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}
check("routine moves Vivy", src.includes("['ceo','coo','vivy'].forEach(function(who){") && src.includes("var a=actorOf(who);") && src.includes("moveActor(a,dt)"));
check("routine poses Vivy", src.includes("poseActor(actors.vivy,dt,t,amp)"));
check("routine plans Vivy", src.includes("updatePlan('vivy')"));
check("door system includes Vivy",
  src.includes("return [actors.ceo,actors.coo,actors.vivy].filter(Boolean)"));
const u0 = src.indexOf("function updateVivyGlb");
const updateFn = src.slice(u0, src.indexOf("\n}\n", u0));
check("updateVivyGlb poses bones via vivyPoseAngles",
  updateFn.includes("vivyPoseAngles") && updateFn.includes("bone.quaternion.slerp"));
check("no whole-model holder lean/rock",
  !/holder\.rotation\.[xz]\s*[+\-]?=/.test(updateFn)
  && updateFn.includes("holder.rotation.set(0,0,0)"));
check("no no-rig label", !src.includes("no-rig") && src.includes("await rigVivySkeleton(gltf.scene)") && src.includes("new THREE.SkinnedMesh"));
if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("ok Vivy procedural path removed; skeletal path in check-vivy-skeleton.mjs");
