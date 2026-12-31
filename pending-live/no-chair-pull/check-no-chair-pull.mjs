// Deterministic no-chair-pull check (Leo 2026-12-31: 移除拉櫈動畫).
// Sitting/standing must never move the chair: no pullOut distance on
// the spot, no sinusoidal pull in the sit/stand animation, and the
// seat visual offset is always zero. The sit/stand body animation
// (sitBlend), permanent chair facing yaw (seatYawOf) and approach/
// exit points stay.
import { readFileSync } from "node:fs";

const scene = readFileSync(
  new URL("../client/src/office/scene.ts", import.meta.url), "utf8");

let failures = 0;
function check(name, ok) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) failures++;
}

check("no pullOut distance anywhere", !scene.includes("pullOut"));
check("no pull variable in sit/stand animation",
  !/\bpull2?\b/.test(scene.split("function updateSeatAnim")[1]
    ?.split("function seatDepartureGate")[0] || "x"));
check("seat visual offset is always zero",
  scene.includes("a.seatVisual={itemId:spot.itemId,dx:0,dz:0,rot:0};"));
check("setSeatVisual takes no pull/rot arguments",
  scene.includes("function setSeatVisual(a,spot){") &&
  !scene.includes("setSeatVisual(a,spot,pull") &&
  !scene.includes("setSeatVisual(a,spot,0,0)"));
check("sit body animation retained (sitBlend)",
  scene.includes("a.sitBlend=easeSeat") &&
  scene.includes("a.sitBlend=1-easeSeat"));
check("stand step-to-exit retained",
  scene.includes("anim.exitX-anim.fromX"));
check("permanent chair facing yaw retained (no double-flip)",
  scene.includes("grp.rotation.y=base+(item.rot||0)*Math.PI/180+seatYawOf(item);"));
check("approach/exit points retained",
  scene.includes("approach=local(lx,approachSign*(item.d/2+spec.approachGap));"));

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("ok no chair pull");
