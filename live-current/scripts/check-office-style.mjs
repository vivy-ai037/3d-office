// Deterministic office-style check (Leo approved 2026-12-31):
// grey carpet tile / light wood floors, warm-white + glass
// partitions with aluminium frame, double glass meeting doors.
// Proves, headless on the real modules + scene source:
//  - carpet/wood floors are ONE merged vertex-colour geometry per
//    piece (seams, alternating tones, grain, restrained teal accent)
//  - floorBatches instances merged pieces (draws bounded by
//    spatial bins x variants, never per tile) and restores originals
//  - every door is two leaves hinged at both posts, handles at the
//    centre seam, and doorApplyAngle swings both leaves in sync
//  - wall / doorwall / glasswall / pillar / room-door builders use
//    the warm-white + aluminium + frosted-glass appearance path
// Run: node scripts/check-office-style.mjs
import { readFileSync } from "node:fs";
import * as T from "three";
import {
  OFFICE_STYLE, floorMeshFor, doubleDoorLeafSpecs, carpetVariant,
} from "../client/src/office/floorStyle.js";
import { floorBatches } from "../client/src/office/floorBatches.js";

const scene = readFileSync(
  new URL("../client/src/office/scene.ts", import.meta.url), "utf8");
let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : " " + detail}`);
  if (!ok) failures++;
}
function branch(kind, nextKind) {
  const start = scene.indexOf(`item.kind==='${kind}'`);
  const end = nextKind
    ? scene.indexOf(`item.kind==='${nextKind}'`, start) : start + 4000;
  return start < 0 ? "" : scene.slice(start, end < 0 ? start + 4000 : end);
}
// Vertex colours are linear-space; compare against converted hexes.
function colorTiles(geo, hex) {
  const c = new T.Color(hex), attr = geo.getAttribute("color");
  let verts = 0;
  for (let i = 0; i < attr.count; i++) {
    if (Math.abs(attr.getX(i) - c.r) < 1e-4
      && Math.abs(attr.getY(i) - c.g) < 1e-4
      && Math.abs(attr.getZ(i) - c.b) < 1e-4) verts++;
  }
  return verts / 24; // 24 verts per merged box
}

// --- carpet: merged geometry, seams, tones, restrained accent ---
{
  let accentTiles = 0, totalTiles = 0;
  for (let v = 0; v < 6; v++) {
    // find a position whose variant is v
    let item = null;
    for (let x = -20; x < 20 && !item; x += 2)
      for (let z = -20; z < 20 && !item; z += 2)
        if (carpetVariant({ x, z }) % 6 === v)
          item = { kind: "floor_carpet", w: 2, d: 2, x, z };
    const mesh = floorMeshFor(T, item);
    const geo = mesh.geometry;
    check(`carpet variant ${v}: one merged mesh, batch-tagged`,
      mesh.isMesh && !!mesh.userData.officeFloorBatch
      && geo.getAttribute("color").count === (1 + 16) * 24,
      `verts=${geo.getAttribute("color").count}`);
    check(`carpet variant ${v}: seam base + grey tones present`,
      colorTiles(geo, OFFICE_STYLE.carpetSeam) === 1
      && OFFICE_STYLE.carpetTones
        .filter((t) => colorTiles(geo, t) > 0).length >= 3);
    accentTiles += colorTiles(geo, OFFICE_STYLE.carpetAccent);
    totalTiles += 16;
  }
  check("teal accent restrained (<=5% of carpet tiles)",
    accentTiles > 0 && accentTiles / totalTiles <= 0.05,
    `accent=${accentTiles}/${totalTiles}`);
  const a = floorMeshFor(T, { kind: "floor_carpet", w: 2, d: 2, x: 0, z: 0 });
  const b = floorMeshFor(T, { kind: "floor_carpet", w: 2, d: 2, x: 0, z: 0 });
  check("carpet geometry cached/shared per variant",
    a.geometry === b.geometry && a.geometry.userData.officeShared === true);
}

// --- wood: merged planks, seams, grain ---
for (const kind of ["floor", "floor_oak", "floor_dark"]) {
  const mesh = floorMeshFor(T, { kind, w: 2, d: 2, x: 0, z: 0 });
  const boxes = mesh.geometry.getAttribute("color").count / 24;
  // 1 seam base + 8 rows x 2 planks + 32 grain strips
  check(`${kind}: merged plank geometry (seams+grain, one mesh)`,
    boxes === 1 + 16 + 32 && !!mesh.userData.officeFloorBatch,
    `boxes=${boxes}`);
}
check("non-merged floor kinds keep existing builders",
  floorMeshFor(T, { kind: "floor_white", w: 2, d: 2, x: 0, z: 0 }) === null);

// --- instancing: draws bounded, originals restored ---
{
  const office = new T.Group();
  const batch = floorBatches(T, office, () => true);
  const items = [], groups = {};
  let n = 0;
  // A plate-sized floor: 18x12 pieces, wood zone in one corner.
  for (let x = -17; x <= 17; x += 2) for (let z = -11; z <= 11; z += 2) {
    const kind = x > 8 && z < -4 ? "floor_oak" : "floor_carpet";
    const item = { id: `f${n++}`, kind, x, z, w: 2, d: 2, hidden: false };
    const group = new T.Group();
    group.position.set(x, 0, z);
    group.add(floorMeshFor(T, item));
    office.add(group);
    items.push(item); groups[item.id] = { group };
  }
  batch.rebuild(items, groups, true);
  const stats = batch.stats();
  const singletons = items.length - stats.sourceMeshes;
  const totalDraws = stats.instanceDraws + singletons;
  console.log(`  floor draws: ${items.length} pieces -> ${totalDraws} draws`
    + ` (${stats.instanceDraws} instanced + ${singletons} singleton)`);
  check("merged floors instance (draws << pieces)",
    totalDraws <= items.length / 4
    && stats.savedDraws === stats.sourceMeshes - stats.instanceDraws,
    JSON.stringify(stats));
  check("instanced originals hidden, singletons stay visible",
    items.filter((i) => !groups[i.id].group.children[0].visible).length
      === stats.sourceMeshes);
  batch.rebuild(items, groups, false);
  check("batching off restores every original (build mode)",
    items.every((i) => groups[i.id].group.children[0].visible));
}

// --- double door specs + animation mapping ---
{
  const specs = doubleDoorLeafSpecs(1, 0.09);
  check("door w=1: two leaves hinged at both posts",
    specs.length === 2
    && Math.abs(specs[0].hingeX + 0.41) < 1e-9 && specs[0].dir === 1
    && Math.abs(specs[1].hingeX - 0.41) < 1e-9 && specs[1].dir === -1);
  check("handles meet at the centre seam",
    specs.every((s) => Math.abs(s.hingeX + s.dir * s.leafW) < 1e-9));
  // Run the real doorApplyAngle from scene.ts.
  const start = scene.indexOf("function doorApplyAngle");
  const fn = scene.slice(start, scene.indexOf("\n}", start) + 2);
  const doorApplyAngle = new Function(`${fn}\nreturn doorApplyAngle;`)();
  for (const swingSide of [1, -1]) {
    const leaves = specs.map((s) => ({
      pivot: { rotation: { y: 0 } }, closed: 0, dirSign: s.dir,
      hingeX: s.hingeX, leafW: s.leafW,
    }));
    doorApplyAngle({ leaves, swingSide, angle: 1.75 });
    const [l, r] = leaves;
    // Free-edge z displacement: dir*leafW rotated by pivot.y.
    const freeZ = (leaf) =>
      -Math.sin(leaf.pivot.rotation.y) * leaf.dirSign * leaf.leafW;
    check(`swing ${swingSide}: both leaves rotate in sync, same side`,
      Math.abs(Math.abs(l.pivot.rotation.y) - 1.75) < 1e-9
      && Math.abs(l.pivot.rotation.y + r.pivot.rotation.y) < 1e-9
      && Math.sign(freeZ(l)) === Math.sign(freeZ(r))
      && Math.abs(freeZ(l)) > 0.3,
      `rot=${l.pivot.rotation.y},${r.pivot.rotation.y}`);
  }
}

// --- appearance paths in the builders ---
check("aluminium frame material", scene.includes(
  "var frameMat=mat(STYLE.alu,0.4,0.35);"));
check("plate reads as grey carpet", scene.includes(
  "mat(STYLE.plateCarpet,0.98)"));
const wall = branch("wall", "doorwall");
check("wall: warm-white + panel lines + skirting + frosted band",
  wall.includes("STYLE.warmWhite") && wall.includes("STYLE.panelLine")
  && wall.includes("STYLE.skirting") && wall.includes("frostedGlassMat")
  && wall.includes("STYLE.alu"));
const doorwall = branch("doorwall", "floor");
check("doorwall: warm-white + aluminium door frame, no walnut",
  doorwall.includes("STYLE.warmWhite") && doorwall.includes("STYLE.alu")
  && !doorwall.includes("C.walnut"));
const glasswall = branch("glasswall", "door");
check("glasswall: lower panel + clear glass + aluminium frame",
  glasswall.includes("STYLE.warmWhite") && glasswall.includes("roomGlassMat")
  && glasswall.includes("frameMat") && glasswall.includes("STYLE.skirting"));
const door = branch("door", "pillar");
check("build door: double glass leaves, no solid single leaf",
  door.includes("doubleDoorLeafSpecs(w,0.09)")
  && door.includes("glassDoorLeaf(g,spec,2.24,1.12)")
  && !door.includes("C.walnut") && !door.includes("makeLeaf"));
check("glass leaf: frosted glass + long pull handle both faces",
  scene.includes("doorGlassMat") && scene.includes("handleH")
  && scene.includes("[1,-1].forEach(function(face){"));
check("built-in room + meeting doors are double-leaf",
  (scene.match(/doubleDoorLeafSpecs\(len,0\.09\)/g) || []).length === 1
  && scene.includes("doubleDoorLeafSpecs(1.2,0.09)")
  && scene.includes("leaves:leaves") && scene.includes("leaves:meetLeaves"));
check("builtin door sync: centre handle, per-leaf dirSign",
  scene.includes("handleAlong:0,") && scene.includes("dirSign:L.dir,"));
check("carpet/wood floor branches use merged floorMeshFor",
  branch("floor", "floor_white").includes("floorMeshFor(THREE,item)")
  && branch("floor_carpet", "rug").includes("floorMeshFor(THREE,item)"));
check("near-wall fade registration intact",
  (scene.match(/nearWallRegister\(g,null,null\);/g) || []).length >= 3
  && scene.includes("item.kind==='glasswall'||item.kind==='pillar'"));

console.log(failures
  ? `\n${failures} office-style check(s) FAILED`
  : "\nall office-style checks passed");
process.exit(failures ? 1 : 0);
