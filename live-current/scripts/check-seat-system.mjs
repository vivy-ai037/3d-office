// Deterministic seat-system + sync-panel check:
// all seats public (Leo 2026-12-31), preferred-workstation identity,
// sofa/bench slots, pose families and seat scoring are exercised
// directly against seats.ts with the real v9 labels; chair-model
// seat-top contracts, reserve/release wiring, sit/stand animation
// and the compact sync panel are asserted in source.
// Run: bun scripts/check-seat-system.mjs
import { readFileSync } from "node:fs";
import { stage4bParts } from "../client/src/office/stage4bFurnitureData.js";
import { stage4cParts } from "../client/src/office/stage4cFurnitureData.js";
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

check("CEO chair identity is ceo (preference only)", seatOwnerOf(ceoChair, items) === "ceo");
check("CCO隊長 chair identity is vivy (preference only)", seatOwnerOf(ccoChair, items) === "vivy");
check("COO主椅 identity is coo (preference only)", seatOwnerOf(cooChair, items) === "coo");
check("everyone may sit CEO chair (public)",
  canSitOn("coo", ceoChair, items) && canSitOn("vivy", ceoChair, items)
  && canSitOn("ceo", ceoChair, items));
check("everyone may sit Vivy/CCO chair (public)",
  canSitOn("ceo", ccoChair, items) && canSitOn("vivy", ccoChair, items));
check("future AI1 seat is public too",
  seatOwnerOf(futureChair, items) === "future:ceo-ai1"
  && canSitOn("ceo", futureChair, items)
  && canSitOn("coo", futureChair, items)
  && canSitOn("vivy", futureChair, items));
check("future 組長AI5 workstation is public too",
  seatOwnerOf(futureWs, items) === "future:coo-ai5"
  && canSitOn("coo", futureWs, items));
check("meeting chair is public",
  canSitOn("ceo", meetingChair, items) && canSitOn("coo", meetingChair, items)
  && canSitOn("vivy", meetingChair, items));
check("CEO rest sofa is public, no zone owner",
  seatZoneOwner(ceoSofa) === null && canSitOn("ceo", ceoSofa, items)
  && canSitOn("coo", ceoSofa, items) && canSitOn("vivy", ceoSofa, items));
check("unlabelled chair beside CEO desk inherits identity",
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
  && SEAT_KIND_SPECS.sofa.seatTop === 0.44
  && SEAT_KIND_SPECS.bench.seatTop === 0.5);
check('seatAnchor = seatTop + 0.09 for every seat kind (Leo批 hips=座面+0.09)',
  Object.values(SEAT_KIND_SPECS).every(sp =>
    Math.abs(sp.seatAnchor - (sp.seatTop + 0.09)) < 1e-9));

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
check("coastal armchair seat top 0.63 in builder",
  stage4cParts.armchair.seat===SEAT_KIND_SPECS.armchair.seatTop &&
  stage4cParts.armchair.parts.some(p=>p[0]==="box"&&Math.abs(p[1][1]+p[2][1]/2-.63)<1e-6&&p[1][2]<0) &&
  scene.includes("buildCoastalPantryFurniture(g,item,{T:THREE,box,sph})"));
const sofaSpec = stage4bParts.sofa;
check("coastal sofa cushion top 0.44 and both slots covered",
  sofaSpec.seat === SEAT_KIND_SPECS.sofa.seatTop &&
  sofaSpec.parts.filter(p=>p[0]==="box"&&Math.abs(p[1][1]+p[2][1]/2-.44)<1e-6).length===2 &&
  [0,1].every(slot=>sofaSpec.parts.some(p=>p[0]==="box"&&Math.abs(p[1][1]+p[2][1]/2-.44)<1e-6&&Math.abs(p[1][0]+seatSlotX(sofa,slot))<p[2][0]/2)) &&
  scene.includes("slotCenters:Array.from({length:seatSlotCount(item)}"));
check("bench seat top 0.50 in builder",
  scene.includes("box(g,w-0.08,0.07,0.095,0xc99a68,0,0.465"));
check("chair GLB fallback armrests + casters present",
  scene.includes("office-chair GLB procedural approximation"));
check("reserve before walking, release on failure",
  scene.includes("if(!reserveSeat(who,spot))return false;")
  && scene.includes("releaseSeatKey(who,spot.key)"));
check("deskSpot prefers own chair, else free public work seat",
  scene.includes("preferred seat taken (or none): nearest free public work seat")
  && scene.includes("ownerOfCached(i)===who&&workKind(i)"));
check("meeting uses real chairs, no air sitting",
  scene.includes("/會議/.test(i.label||'')")
  && !scene.includes("key:room.id+':meet:'+who"));
check("sit/stand animation + chair visual restore",
  scene.includes("function startSitAnim") && scene.includes("function startStandAnim")
  && scene.includes("applySeatVisuals")
  // chair facing is a permanent visual yaw (empty = occupied, Leo
  // 2026-12-31), so the animation must not add its own 180° turn
  && scene.includes("seatYawOf(item);")
  // no chair-pull animation (Leo removed it 2026-12-31)
  && !scene.includes("pullOut")
  && !scene.includes("flipped?Math.PI"));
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
