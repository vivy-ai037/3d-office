// Deterministic seat-system + sync-panel check (2026-12-30):
// main-workstation ownership, future team seats, private zones,
// sofa/bench slots, pose families and seat scoring are exercised
// directly against seats.ts with the real v9 labels; chair-model
// seat-top contracts, reserve/release wiring, sit/stand animation
// and the compact sync panel are asserted in source.
// Run: bun scripts/check-seat-system.mjs
import { readFileSync } from "node:fs";
import {
  SEAT_KIND_SPECS, seatSlotCount, seatSlotX, seatOwnerOf,
  seatZoneOwner, canSitOn, isMainWorkstationOf, seatPoseFor,
  seatScore,
} from "../client/src/office/seats.ts";

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}
const item = (kind, label, x = 0, z = 0, w = 1, d = 1, extra = {}) =>
  ({ id: label, kind, label, x, z, w, d, rot: 0, exist: null, hidden: false, ...extra });

// v9 main workstations (real labels/coords from the saved layout)
const ceoDesk = item("desk", "CEO房枱", -16, -13, 2, 1);
const ceoChair = item("cat_chair", "CEO椅面向枱", -16, -14);
const ccoDesk = item("desk", "CCO隊長枱", -2, -12.5, 2, 1);
const ccoChair = item("chair", "CCO隊長椅面向枱", -2, -13.5);
const cooWs = item("workstation", "COO隊長workstation", 20, -13, 2, 1);
const cooChair = item("cat_chair", "COO主椅面向枱", 20, -14);
const meetingChair = item("chair", "會議椅面向枱", -20, 5);
const ceoSofa = item("sofa", "CEO休息梳化", -12, -13.5, 2.5, 1);
const futureChair = item("chair", "CEO隊 AI1椅面向枱", -21, -3);
const futureWs = item("workstation", "COO隊組長AI5", 18, -9, 2, 1);
const items = [ceoDesk, ceoChair, ccoDesk, ccoChair, cooWs, cooChair,
  meetingChair, ceoSofa, futureChair, futureWs];

check("CEO main chair owned by ceo", seatOwnerOf(ceoChair, items) === "ceo");
check("CCO隊長 chair owned by vivy", seatOwnerOf(ccoChair, items) === "vivy");
check("COO主椅 owned by coo", seatOwnerOf(cooChair, items) === "coo");
check("nobody else sits CEO chair",
  !canSitOn("coo", ceoChair, items) && !canSitOn("vivy", ceoChair, items)
  && canSitOn("ceo", ceoChair, items));
check("nobody else sits Vivy/CCO chair",
  !canSitOn("ceo", ccoChair, items) && canSitOn("vivy", ccoChair, items));
check("future AI1 seat reserved for its future owner",
  seatOwnerOf(futureChair, items) === "future:ceo-ai1"
  && !canSitOn("ceo", futureChair, items));
check("future 組長AI5 workstation reserved",
  seatOwnerOf(futureWs, items) === "future:coo-ai5"
  && !canSitOn("coo", futureWs, items));
check("meeting chair is public",
  canSitOn("ceo", meetingChair, items) && canSitOn("coo", meetingChair, items)
  && canSitOn("vivy", meetingChair, items));
check("CEO rest sofa is CEO-zone only",
  seatZoneOwner(ceoSofa) === "ceo" && canSitOn("ceo", ceoSofa, items)
  && !canSitOn("coo", ceoSofa, items) && !canSitOn("vivy", ceoSofa, items));
check("unlabelled chair beside CEO desk inherits owner",
  seatOwnerOf(item("chair", "椅", -15, -13), items) === "ceo");
check("isMainWorkstationOf", isMainWorkstationOf("ceo", ceoDesk, items)
  && !isMainWorkstationOf("coo", ceoDesk, items));

// Slots: one lockable slot per ~0.95m
check("sofa 2.5m = 2 slots", seatSlotCount(item("sofa", "梳化", 0, 0, 2.5, 1)) === 2);
check("sofa 3.6m = 3 slots", seatSlotCount(item("sofa", "梳化", 0, 0, 3.6, 1.3)) === 3);
check("bench 2m = 2 slots", seatSlotCount(item("bench", "長椅", 0, 0, 2, 0.5)) === 2);
check("chair = 1 slot", seatSlotCount(meetingChair) === 1);
const sofa = item("sofa", "梳化", 0, 0, 2.5, 1);
check("sofa slots do not overlap",
  Math.abs(seatSlotX(sofa, 1) - seatSlotX(sofa, 0)) >= 0.9);

// Calibrated seat tops (builders must draw exactly these)
check("seat tops calibrated",
  SEAT_KIND_SPECS.chair.seatTop === 0.54
  && SEAT_KIND_SPECS.cat_chair.seatTop === 0.57
  && SEAT_KIND_SPECS.armchair.seatTop === 0.63
  && SEAT_KIND_SPECS.sofa.seatTop === 0.82
  && SEAT_KIND_SPECS.bench.seatTop === 0.5);

// Pose families + scoring
check("pose desk/meeting/leisure",
  seatPoseFor(ceoChair, { isMain: true, nearDesk: true, nearTable: false }) === "desk"
  && seatPoseFor(meetingChair, { isMain: false, nearDesk: false, nearTable: true }) === "meeting"
  && seatPoseFor(ceoSofa, { isMain: false, nearDesk: false, nearTable: false }) === "leisure");
check("same-zone seat scores better than far seat",
  seatScore({ dist: 6, zone: "會議", jitter: 0 }, "會議")
  < seatScore({ dist: 6, zone: "大堂", jitter: 0 }, "會議"));

// Source contracts: models, locks, animation, panel
const scene = readFileSync(new URL("../client/src/office/scene.ts", import.meta.url), "utf8");
const markup = readFileSync(new URL("../client/src/office/markup.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../client/src/office/office.css", import.meta.url), "utf8");
check("chair cushion top 0.54 in GLB fallback builder",
  scene.includes("box(g,0.56,0.17,0.54,fabric,0,0.455,-0.02"));
check("armchair cushion top 0.63 in builder",
  scene.includes("box(g,w-0.56,0.17,d-0.42,0xf7c489,0,0.545,-0.05"));
check("sofa cushion top 0.82 in builder",
  scene.includes("box(g,0.86,0.2,d-0.42,0x93d3b8,cx2,0.72,-0.06"));
check("bench seat top 0.50 in builder",
  scene.includes("box(g,w-0.08,0.07,0.095,0xc99a68,0,0.465"));
check("chair GLB fallback armrests + casters present",
  scene.includes("office-chair GLB procedural approximation"));
check("reserve before walking, release on failure",
  scene.includes("if(!reserveSeat(who,spot))return false;")
  && scene.includes("releaseSeatKey(who,spot.key)"));
check("deskSpot never falls back to others' desks",
  !scene.includes("return pickSpot(who,function(i){return i.kind==='desk';})"));
check("meeting uses real chairs, no air sitting",
  scene.includes("/會議/.test(i.label||'')")
  && !scene.includes("key:room.id+':meet:'+who"));
check("sit/stand animation + chair visual restore",
  scene.includes("function startSitAnim") && scene.includes("function startStandAnim")
  && scene.includes("applySeatVisuals") && scene.includes("spot.flipped?Math.PI"));
check("layout change releases locks",
  scene.includes("function resetActorSeat") && scene.includes("releaseActorSeat(who)"));
check("panel: three person rows incl Vivy slider",
  markup.includes("vivyQuotaRange") && markup.includes("personRow")
  && markup.includes("pAvatar"));
check("panel: no WebSocket/command-id long text in sync section",
  !markup.split("共享任務板")[0].includes("WebSocket")
  && !scene.includes("指令 #'+liveState"));
check("dock hides while panel open (no icon overlap)",
  css.includes("#panel.open ~ #charDock{display:none!important}"));
check("quota colour rule kept as one small line",
  markup.includes("綠 ≥50% · 黃 20–49% · 紅"));

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("ok seat system + compact sync panel");
