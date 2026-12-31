// Deterministic chair-facing check (Leo 2026-12-31: 把所有櫈轉返向枱,
// 點會背住張枱). Empty chairs used to render with their backrest
// toward their desk/table — only an occupied chair turned 180°.
// The fix is one permanent visual yaw in seats.ts (seatVisualYaw)
// applied by every render path; this check proves, on the ACTIVE
// saved scene, that every seat serving a desk/table now faces it,
// already-facing seats are untouched, non-serving benches/sofas
// are untouched, empty and occupied share the same visual yaw
// (no double-flip), and approach/exit points stay out of the
// served furniture's footprint.
//
// Usage:
//   bun scripts/check-chair-facing.mjs <layout.json>
// <layout.json> is a getLayout payload (or {"data":{...}} wrapper),
// exported fresh from the getLayout action; never reads/writes DB.
import { readFileSync } from "node:fs";
import {
  SEAT_KIND_SPECS, SEAT_FACE_KINDS, seatServeTarget, seatFacesAway,
  seatVisualYaw, seatSlotX,
} from "../client/src/office/seats.ts";

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}

const file = process.argv[2];
if (!file) {
  console.error("usage: bun scripts/check-chair-facing.mjs <layout.json>");
  process.exit(2);
}
const raw = JSON.parse(readFileSync(file, "utf8"));
const payload = raw.data && Array.isArray(raw.data.items) ? raw.data : raw;
const items = payload.items;
if (!Array.isArray(items)) { console.error("no items array"); process.exit(2); }
const active = (payload.scenes || []).find((s) => s.id === payload.activeSceneId);
console.log(`active scene ${payload.activeSceneId} ${active ? active.name : ""} items=${items.length}`);

// Facing vector of a seat as rendered: sitter faces local -z,
// rotated by saved rot + visual yaw. dot with the direction to the
// served furniture > 0.45 means facing it.
function renderedFacingDot(seat, target) {
  const yaw = ((seat.rot || 0) * Math.PI) / 180 + seatVisualYaw(seat, items);
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const dx = target.x - seat.x, dz = target.z - seat.z;
  const dist = Math.hypot(dx, dz);
  return (fx * dx + fz * dz) / dist;
}
// Approach/exit point, mirroring spotForItem in scene.ts.
function approachOf(seat, slot = 0) {
  const spec = SEAT_KIND_SPECS[seat.kind];
  const th = ((seat.rot || 0) * Math.PI) / 180;
  const ux = Math.cos(th), uz = -Math.sin(th);
  const vx = Math.sin(th), vz = Math.cos(th);
  const flipped = seatFacesAway(seat, items);
  const lx = seatSlotX(seat, slot) * (flipped ? -1 : 1);
  const serve = seatServeTarget(seat, items);
  const sign = serve && Math.abs(serve.dot) > 0.45
    ? (serve.dot > 0 ? -1 : 1) : -1;
  const lz = sign * (seat.d / 2 + spec.approachGap);
  return [seat.x + ux * lx + vx * lz, seat.z + uz * lx + vz * lz];
}
function pointInItem(px, pz, item) {
  const th = ((item.rot || 0) * Math.PI) / 180;
  const dx = px - item.x, dz = pz - item.z;
  const lx = dx * Math.cos(th) - dz * Math.sin(th);
  const lz = dx * Math.sin(th) + dz * Math.cos(th);
  return Math.abs(lx) <= item.w / 2 && Math.abs(lz) <= item.d / 2;
}

const seats = items.filter((i) => !i.hidden && SEAT_FACE_KINDS.has(i.kind));
const serving = [], backFacing = [], alreadyFacing = [], nonServing = [];
for (const seat of seats) {
  const serve = seatServeTarget(seat, items);
  if (!serve) { nonServing.push(seat); continue; }
  serving.push({ seat, serve });
  if (serve.dot > 0.45) backFacing.push({ seat, serve });
  else if (serve.dot < -0.45) alreadyFacing.push({ seat, serve });
}
console.log(`seats=${seats.length} serving=${serving.length} ` +
  `originallyBackFacing=${backFacing.length} alreadyFacing=${alreadyFacing.length} ` +
  `nonServing=${nonServing.length}`);
for (const { seat, serve } of backFacing)
  console.log(`  flip ${seat.kind} ${seat.label} -> ${serve.item.label} ` +
    `dist=${serve.dist.toFixed(2)} dot=${serve.dot.toFixed(2)}`);
for (const { seat, serve } of alreadyFacing)
  console.log(`  keep ${seat.kind} ${seat.label} -> ${serve.item.label} ` +
    `dist=${serve.dist.toFixed(2)} dot=${serve.dot.toFixed(2)}`);

check("every serving seat faces its desk/table after the fix",
  serving.every(({ seat, serve }) => renderedFacingDot(seat, serve.item) > 0.45),
  `${serving.filter(({ seat, serve }) => renderedFacingDot(seat, serve.item) > 0.45).length}/${serving.length} facing`);
check("originally back-facing seats all flip (visual yaw PI)",
  backFacing.every(({ seat }) => seatVisualYaw(seat, items) === Math.PI),
  `${backFacing.length} flipped`);
check("already-facing seats are not turned again (visual yaw 0)",
  alreadyFacing.every(({ seat }) => seatVisualYaw(seat, items) === 0),
  alreadyFacing.map(({ seat }) => seat.label).join(", "));
check("non-serving seats untouched (corridor/terrace benches, lobby sofas)",
  nonServing.every((seat) => seatVisualYaw(seat, items) === 0),
  nonServing.map((s) => s.label).join(", "));
check("no bench flips in the active scene (none serves a table)",
  seats.filter((s) => s.kind === "bench")
    .every((s) => seatVisualYaw(s, items) === 0));
check("rest armchairs 2.0m from tea tables are not missed",
  seats.filter((s) => s.kind === "armchair" && /休息椅/.test(s.label))
    .every((s) => seatFacesAway(s, items)),
  seats.filter((s) => /休息椅/.test(s.label)).map((s) => s.label).join(", "));
check("main-workstation chairs flip to face their desks",
  ["CEO椅面向枱", "CCO隊長椅面向枱", "COO主椅面向枱"].every((label) => {
    const seat = seats.find((s) => s.label === label);
    return seat && seatFacesAway(seat, items);
  }));
check("approach/exit never inside the served furniture footprint",
  serving.every(({ seat, serve }) => {
    const [ax, az] = approachOf(seat);
    return !pointInItem(ax, az, serve.item);
  }));
check("approach/exit never inside any desk/table footprint",
  serving.every(({ seat }) => {
    const [ax, az] = approachOf(seat);
    return !items.some((o) => !o.hidden &&
      ["desk", "workstation", "pc_desk", "table"].includes(o.kind) &&
      pointInItem(ax, az, o));
  }));

// Synthetic cases: the rule itself, independent of the saved scene.
const mk = (kind, label, x, z, rot = 0, w = 1, d = 1) =>
  ({ id: label, kind, label, x, z, w, d, rot, exist: null, hidden: false });
const desk = mk("desk", "枱", 0, 1, 0, 2, 1); // on chair local +z (backrest side)
const backChair = mk("chair", "背向椅", 0, 0);
const frontChair = mk("chair", "正向椅", 0, 2); // desk on local -z: already facing
const farBench = mk("bench", "走廊長椅", 0, -6, 0, 2, 0.5);
const tableBench = mk("bench", "枱邊長椅", 5, 0, 0, 2, 0.5);
const benchTable = mk("table", "茶几", 5, 1.2, 0, 1.2, 0.8);
const synth = [desk, backChair, frontChair, farBench, tableBench, benchTable];
check("synthetic back-facing chair flips", seatVisualYaw(backChair, synth) === Math.PI);
check("synthetic already-facing chair does not flip", seatVisualYaw(frontChair, synth) === 0);
check("synthetic far bench does not flip", seatVisualYaw(farBench, synth) === 0);
check("synthetic bench truly serving a table flips",
  seatVisualYaw(tableBench, synth) === Math.PI);

// Source contracts: one visual yaw, every render path, no double-flip.
const scene = readFileSync(new URL("../client/src/office/scene.ts", import.meta.url), "utf8");
check("empty chair: ECS transform applies seatYawOf (GLB + procedural group)",
  scene.includes("visualYaw:seatYawOf(item)") &&
  scene.includes("r.group.rotation.y=r.baseRot+tr.rot*Math.PI/180+(r.visualYaw||0)"));
check("occupied chair: applySeatVisuals adds the same seatYawOf, no second flip",
  scene.includes("grp.rotation.y=base+(item.rot||0)*Math.PI/180+seatYawOf(item);"));
check("sit/stand animation adds no rotation (no occupied-only flip left)",
  !scene.includes("flipped?Math.PI") && scene.includes("setSeatVisual(a,spot);"));
check("build-mode ghost previews the same facing",
  scene.includes("seatYawOf({id:'ghost'"));
check("sitter faces the furniture when flipped, anchor mirrors with the turn",
  scene.includes("flipped=seatFacesAway(item,bmItems)") &&
  scene.includes("if(flipped)faceYaw=th;") &&
  scene.includes("seatSlotX(item,slot)*(flipped?-1:1)"));
check("no chair-pull animation (Leo removed it 2026-12-31)",
  !scene.includes("pullOut"));
check("approach sign is opposite the served desk/table",
  scene.includes("?(serveT.dot>0?-1:1):-1;"));
check("InstancedMesh batches carry no seat kinds (chairs are per-item groups)",
  scene.includes("(!BM_DESK_PROP[item.kind]&&item.kind!=='pc_desk'&&item.kind!=='plant')"));
check("saved layout rot is never rewritten by the facing fix",
  !/item\.rot\s*=[^=]/.test(scene.split("function seatYawOf")[1]?.split("ecsWorld.addSystem")[0] || ""));

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("ok chair facing");
