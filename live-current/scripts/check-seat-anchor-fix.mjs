// Deterministic seat-anchor regression check (2026-12-31).
// Leo saw characters sunk into chairs on his real device although
// the seat anchor was "applied": the old lift seatTop-0.66 pushed
// everyone DOWN. This check pins the measured per-character butt
// contact point against every seat kind's cushion top, at desktop
// root scale 1 and phone root scale 1.22, and asserts the old
// formula/clamp cannot come back.
// Run: bun scripts/check-seat-anchor-fix.mjs
import { readFileSync } from "node:fs";
import {
  SEAT_KIND_SPECS, CHAR_SEAT_CALIBRATION, seatLiftFor, seatForwardFor,
} from "../client/src/office/seats.ts";

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}

// Measured on the real GLBs at Live scale (height -> 1.75m):
// butt contact y in full sit pose with lift 0.
check("calibration pinned",
  CHAR_SEAT_CALIBRATION.ceo.buttY === 0.23
  && CHAR_SEAT_CALIBRATION.coo.buttY === 0.31
  && CHAR_SEAT_CALIBRATION.vivy.buttY === 0.04);

for (const who of ["ceo", "coo", "vivy"]) {
  for (const [kind, spec] of Object.entries(SEAT_KIND_SPECS)) {
    for (const rootScale of [1, 1.22]) {
      const lift = seatLiftFor(who, spec.seatTop, rootScale);
      // holder lives inside the scaled root: world butt height
      const buttWorld = rootScale * (CHAR_SEAT_CALIBRATION[who].buttY + lift);
      check(`${who} on ${kind} scale ${rootScale}: butt == seatTop`,
        Math.abs(buttWorld - spec.seatTop) < 1e-9,
        `lift ${lift.toFixed(3)} butt ${buttWorld.toFixed(3)} seat ${spec.seatTop}`);
    }
  }
}

// Chair lift must be UP for everyone (old formula gave -0.10).
check("chair lift up, not down",
  seatLiftFor("ceo", 0.54) > 0.3
  && seatLiftFor("coo", 0.54) > 0.2
  && seatLiftFor("vivy", 0.54) > 0.49);

// Back clearance on the office chair: back extent behind hips
// (measured) vs backrest inner face at local z +0.185.
const BACK_EXTENT = { ceo: 0.33, coo: 0.32, vivy: 0.37 };
for (const who of ["ceo", "coo", "vivy"]) {
  const anchorZ = SEAT_KIND_SPECS.chair.anchorZ - seatForwardFor(who, "chair");
  check(`${who} back clears chair backrest`,
    anchorZ + BACK_EXTENT[who] <= 0.185 + 0.01,
    `anchorZ ${anchorZ.toFixed(2)} back ${(anchorZ + BACK_EXTENT[who]).toFixed(3)}`);
}
check("no forward shift on bench/bed/desk",
  seatForwardFor("ceo", "bench") === 0
  && seatForwardFor("vivy", "bed") === 0
  && seatForwardFor("coo", "desk") === 0);

// Source contracts: old formula and clamp gone, single lift path.
const scene = readFileSync(new URL("../client/src/office/scene.ts", import.meta.url), "utf8");
const seats = readFileSync(new URL("../client/src/office/seats.ts", import.meta.url), "utf8");
check("old seatTop-0.66 formula gone",
  !/seatLift=seatTop===null\?null\s*:Math\.max/.test(scene)
  && seats.includes("return seatTop / (rootScale || 1) - cal.buttY;"));
check("no lift clamp",
  !scene.includes("Math.max(-0.1,Math.min(0.25,seatTop"));
check("spotForItem uses calibrated lift + forward",
  scene.includes("seatLiftFor(who,seatTop,actorOf(who)?.g.scale.y||1,rigStateOf(who).seatContact)")
  && scene.includes("spec.anchorZ-seatForwardFor(who,item.kind,rigStateOf(who).seatContact)"));
check("CEO lift not dropped by truthiness",
  scene.includes("spot.seatTop/(a.g.scale.y||1)-(state.seatContact?.buttY??.31)"));

console.log(failures ? `\n${failures} FAIL` : "\nALL PASS");
process.exit(failures ? 1 : 0);
