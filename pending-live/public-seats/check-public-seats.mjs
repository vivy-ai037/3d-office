// Deterministic check: ALL seats public (Leo 2026-12-31).
// Former CEO/COO/Vivy main workstations, rest zones, future-team
// seats and legacy seatOwner settings must not restrict anyone;
// one character per seat slot (engine lock) must remain.
// Run from Live source root: bun scripts/check-public-seats.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  canSitOn, seatZoneOwner, assignSeatOwner, isOwnershipKind,
  seatSlotCount,
} from "../client/src/office/seats.ts";
import { interactionEligibility }
  from "../client/src/office/furniture-interaction.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
let failures = 0;
function check(name, ok) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
  if (!ok) failures++;
}
const item = (id, kind, label, x = 0, z = 0, w = 1, d = 1, extra = {}) =>
  ({ id, kind, label, x, z, w, d, rot: 0, exist: null, hidden: false, ...extra });
const PEOPLE = ["ceo", "coo", "vivy"];
const seats = [
  item("c1", "cat_chair", "CEO椅面向枱", -16, -14),
  item("c2", "cat_chair", "COO主椅面向枱", 20, -14),
  item("c3", "chair", "CCO隊長椅面向枱", -2, -13.5),
  item("s1", "sofa", "CEO休息梳化", -12, -13.5, 2.5, 1),
  item("s2", "sofa", "Vivy休息梳化", 4, 4, 2.5, 1),
  item("b1", "bench", "COO訪客長椅", 6, 6, 2, 0.5),
  item("f1", "chair", "CEO隊 AI1椅面向枱", -21, -3),
  item("w1", "workstation", "COO隊組長AI5", 18, -9, 2, 1),
  item("d1", "desk", "CEO房枱", -16, -13, 2, 1, { exist: "ceoDesk" }),
  item("l1", "chair", "會議椅", 0, 0, 1, 1, { seatOwner: "ceo" }),
  item("l2", "sofa", "梳化", 3, 3, 2.5, 1, { seatOwner: "vivy" }),
];
for (const s of seats)
  check(`all may sit ${s.label}`,
    PEOPLE.every((who) => canSitOn(who, s, seats)
      && interactionEligibility(who, s, seats, {}).ok));
check("no zone owner anywhere",
  seats.every((s) => seatZoneOwner(s) === null));
check("assign cannot recreate exclusivity",
  assignSeatOwner(seats, "c1", "ceo").item.seatOwner === "public"
  && assignSeatOwner(seats, "s1", "vivy").item.seatOwner === "public"
  && PEOPLE.every((who) => canSitOn(who, seats[0], seats)));
check("ownership row never offered",
  seats.every((s) => !isOwnershipKind(s.kind)));
// one character per slot retained
const sofa = seats[3];
check("sofa slots still counted per slot", seatSlotCount(sofa) === 2);
check("occupied single chair greys others, holder ok",
  interactionEligibility("coo", seats[0], seats, { "c1:0": "ceo" }).reason === "有人坐緊"
  && interactionEligibility("ceo", seats[0], seats, { "c1:0": "ceo" }).ok);
check("sofa one free slot callable, both locked not",
  interactionEligibility("vivy", sofa, seats, { "s1:0": "ceo" }).ok
  && !interactionEligibility("vivy", sofa, seats,
    { "s1:0": "ceo", "s1:1": "coo" }).ok);
// engine wiring contracts
check("usableSpots: no owner filter, lock retained",
  scene.includes("all seats public: no owner/zone/setting filter")
  && !scene.includes("if(setting!=='public'&&setting!==who)return;")
  && !scene.includes("if(ow&&ow!==who)return;")
  && scene.includes("if(held&&held!==who)return; /* one chair, one character */")
  && scene.includes("function reserveSeat(who,spot)"));
check("deskSpot: preference then free public seat, no overlap fallback",
  scene.includes("preferred seat taken (or none): nearest free public work seat")
  && scene.includes("desk spots shadowed by a"));
check("card badge always public",
  scene.includes("'<span class=\"fiBadge fiPublic\">公共</span>'")
  && !scene.includes("seatOwnerLabel(owner)+' 專屬'"));
if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("public seats checks: all pass");
