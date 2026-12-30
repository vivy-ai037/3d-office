// Central main corridor reachability for the ACTIVE saved scene.
//
// Usage:
//   node scripts/check-central-corridor.mjs [layout.json]
//
// With <layout.json> (a getLayout payload, or {"data":{...}}
// wrapper, exported fresh from the getLayout action) this proves
// the ACTIVE saved scene. With no argument it runs against the
// built-in fixture below — three team areas walled off north of
// the central corridor band — so the check is runnable bare
// instead of sitting at exit 2 (2026-12-30); fixture mode is
// labelled in the output and does NOT prove the active scene.
// This script never reads or writes the database.
//
// CEO consensus 2026-12-30 05:47 HKT: the 4 remaining 1.0m gaps at
// the g20/g23 team-divider north ends are not passages and were
// sealed (sealTeamDividerGaps); the three teams use the central main
// corridor. This check proves that route still works under the
// shipped character model (scene.ts bmColliders + charLegPath):
// solid pieces block, doors never block, a doorwall blocks except
// its 1.05m doorway, fixed legacy colliders only while an exist=prop1
// piece is visible, A* on the shipped 0.5m grid (BM_CELL) with
// CHAR_R=0.26 clearance, 8-direction, no corner cutting, cells
// within 0.55m of an endpoint unblocked (seat spots). Grid is the
// 36x24m plate; routes between the three team work areas must exist
// and cross the central corridor band z[-1.75..-0.75].
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (file === "--help" || file === "-h") {
  console.log("usage: node scripts/check-central-corridor.mjs [layout.json]");
  console.log("  no argument: built-in corridor fixture (labelled, not the active scene)");
  console.log("  layout.json: getLayout payload proving the active saved scene");
  process.exit(0);
}
// Built-in fixture: divider walls at x=±6 from the north edge
// (z=-12) down to z=-2.25, so the only way between the three team
// areas (zone centres z=-4.5) is south through the central
// corridor band z[-1.75..-0.75]; desks sit off the zone centres.
// Mirrors the shipped consensus geometry, not the saved scene.
const FIXTURE = {
  activeSceneId: null,
  scenes: [],
  items: [
    { id: "fix-divider-west", kind: "wall", x: -6, z: -7.125, w: 0.3, d: 9.75, rot: 0, hidden: false },
    { id: "fix-divider-east", kind: "wall", x: 6, z: -7.125, w: 0.3, d: 9.75, rot: 0, hidden: false },
    { id: "fix-desk-ceo", kind: "desk", x: -13.5, z: -6, w: 1.8, d: 0.9, rot: 0, hidden: false },
    { id: "fix-desk-vivy", kind: "desk", x: -1.5, z: -6, w: 1.8, d: 0.9, rot: 0, hidden: false },
    { id: "fix-desk-coo", kind: "desk", x: 13.5, z: -6, w: 1.8, d: 0.9, rot: 0, hidden: false },
    { id: "fix-door-ceo", kind: "doorwall", x: -6, z: -2.25, w: 1.6, d: 0.3, rot: 90, hidden: false },
  ],
};
const raw = file ? JSON.parse(readFileSync(file, "utf8")) : FIXTURE;
if (!file)
  console.log("FIXTURE mode (no layout.json): built-in corridor fixture,"
    + " NOT the active saved scene — pass a getLayout export to prove that.");
const payload = raw.data && Array.isArray(raw.data.items) ? raw.data : raw;
const items = payload.items;
if (!Array.isArray(items)) { console.error("no items array in layout json"); process.exit(2); }
const active = (payload.scenes || []).find((s) => s.id === payload.activeSceneId);

const NONSOLID = new Set(["floor", "floor_oak", "floor_dark", "floor_white",
  "floor_marble", "floor_tatami", "floor_stone", "floor_grass", "floor_sand",
  "floor_concrete", "floor_carpet", "rug", "curtain", "painting", "mirror",
  "clock", "pendant_light", "sign", "decor"]);
const CHAR_R = 0.26, CELL = 0.5;

const colliders = [];
for (const item of items) {
  if (item.hidden || NONSOLID.has(item.kind) || item.kind === "door") continue;
  if (item.kind === "doorwall") {
    const segW = Math.max(0, (item.w - 1.05) / 2);
    if (segW <= 0.05) continue;
    const th = (item.rot || 0) * Math.PI / 180;
    for (const s of [-1, 1]) {
      const lx = s * (0.525 + segW / 2);
      colliders.push({ id: `${item.id}:${s}`, x: item.x + Math.cos(th) * lx,
        z: item.z - Math.sin(th) * lx, w: segW, d: item.d, rot: item.rot });
    }
  } else if (item.kind !== "room") {
    colliders.push({ id: item.id, x: item.x, z: item.z, w: item.w, d: item.d, rot: item.rot });
  }
}
if (items.some((i) => !i.hidden && i.exist === "prop1")) {
  for (const [x, z] of [[-11.2, -7.3], [-3.8, -7.3], [-11.2, -3.55],
    [-8.6, -3.55], [-6, -3.55], [-3.4, -3.55]])
    colliders.push({ id: "workstation", x, z, w: 1.7, d: 0.85, rot: 0 });
  colliders.push({ id: "receptionCounter", x: 3, z: 7.55, w: 3.5, d: 0.9, rot: 0 });
  colliders.push({ id: "taskBoardWall", x: -12.84, z: -5.2, w: 0.3, d: 5.55, rot: 0 });
}

function pointInRect(px, pz, c, pad) {
  const th = (c.rot || 0) * Math.PI / 180;
  const dx = px - c.x, dz = pz - c.z;
  const lx = dx * Math.cos(th) - dz * Math.sin(th);
  const lz = dx * Math.sin(th) + dz * Math.cos(th);
  return Math.abs(lx) <= c.w / 2 + pad && Math.abs(lz) <= c.d / 2 + pad;
}

const cols = 72, rows = 48; // 36x24m plate at 0.5m
const centre = (cx, cz) => [-18 + (cx + 0.5) * CELL, -12 + (cz + 0.5) * CELL];
const blockedBase = new Uint8Array(cols * rows);
for (let cz = 0; cz < rows; cz++)
  for (let cx = 0; cx < cols; cx++) {
    const [px, pz] = centre(cx, cz);
    if (colliders.some((c) => pointInRect(px, pz, c, CHAR_R)))
      blockedBase[cz * cols + cx] = 1;
  }

// Walkable components on the plate grid (8-dir, no corner cutting).
const comp = new Int32Array(cols * rows).fill(-1);
const sizes = [];
for (let cz = 0; cz < rows; cz++)
  for (let cx = 0; cx < cols; cx++) {
    if (blockedBase[cz * cols + cx] || comp[cz * cols + cx] >= 0) continue;
    const cid = sizes.length, queue = [[cx, cz]];
    comp[cz * cols + cx] = cid;
    let n = 0;
    while (queue.length) {
      const [x0, z0] = queue.pop(); n++;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        const nx = x0 + dx, nz = z0 + dz;
        if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
        if (blockedBase[nz * cols + nx] || comp[nz * cols + nx] >= 0) continue;
        if (dx && dz && (blockedBase[z0 * cols + nx] || blockedBase[nz * cols + x0])) continue;
        comp[nz * cols + nx] = cid; queue.push([nx, nz]);
      }
    }
    sizes.push(n);
  }
const main = Math.max(...sizes);

// A* exactly as charLegPath: endpoint neighbourhoods unblocked.
function astar(from, to) {
  const blocked = new Uint8Array(blockedBase);
  const cellOf = (pt) => ({
    x: Math.max(0, Math.min(cols - 1, Math.floor((pt[0] + 18) / CELL))),
    z: Math.max(0, Math.min(rows - 1, Math.floor((pt[1] + 12) / CELL))),
  });
  for (const pt of [from, to]) {
    const c0 = cellOf(pt);
    for (let cz = Math.max(0, c0.z - 2); cz <= Math.min(rows - 1, c0.z + 2); cz++)
      for (let cx = Math.max(0, c0.x - 2); cx <= Math.min(cols - 1, c0.x + 2); cx++) {
        const c = centre(cx, cz);
        if (Math.hypot(c[0] - pt[0], c[1] - pt[1]) < 0.55) blocked[cz * cols + cx] = 0;
      }
  }
  const start = cellOf(from), goal = cellOf(to);
  blocked[start.z * cols + start.x] = 0;
  blocked[goal.z * cols + goal.x] = 0;
  const gs = new Map(), came = new Map();
  const open = [[0, start.x, start.z]];
  gs.set(start.z * cols + start.x, 0);
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
    const [, cx, cz] = open.splice(bi, 1)[0];
    if (cx === goal.x && cz === goal.z) break;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
      if (blocked[nz * cols + nx]) continue;
      if (dx && dz && (blocked[cz * cols + nx] || blocked[nz * cols + cx])) continue;
      const ng = gs.get(cz * cols + cx) + Math.hypot(dx, dz);
      const ni = nz * cols + nx;
      if (gs.has(ni) && gs.get(ni) <= ng) continue;
      gs.set(ni, ng); came.set(ni, cz * cols + cx);
      open.push([ng + Math.hypot(goal.x - nx, goal.z - nz), nx, nz]);
    }
  }
  const goalIdx = goal.z * cols + goal.x;
  if (!gs.has(goalIdx)) return null;
  const cells = [];
  for (let cur = goalIdx; cur !== undefined; cur = came.get(cur)) cells.push(cur);
  cells.reverse();
  return cells.map((idx) => centre(idx % cols, Math.floor(idx / cols)));
}

const zones = {
  "CEO工作區": [-12, -4.5],
  "Vivy工作區": [0, -4.5],
  "COO工作區": [12, -4.5],
  "中央走廊西": [-11.5, -1],
  "中央走廊中": [0, -1.25],
  "中央走廊東": [11.5, -1],
};
console.log(`active scene id=${payload.activeSceneId} "${active ? active.name : "?"}"`
  + ` items=${items.length} colliders=${colliders.length}`
  + ` grid=${CELL}m plate components=${sizes.length} main=${main} cells`);
let failures = 0;
for (const [a, b] of [["CEO工作區", "Vivy工作區"], ["Vivy工作區", "COO工作區"],
  ["CEO工作區", "COO工作區"], ["CEO工作區", "中央走廊中"],
  ["Vivy工作區", "中央走廊中"], ["COO工作區", "中央走廊中"],
  ["中央走廊西", "中央走廊中"], ["中央走廊中", "中央走廊東"]]) {
  const path = astar(zones[a], zones[b]);
  if (!path) { console.log(`FAIL route ${a} -> ${b}: unreachable`); failures++; continue; }
  let len = 0;
  for (let i = 1; i < path.length; i++)
    len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  const corridor = path.filter(([, z]) => z >= -1.75 && z <= -0.75);
  const crosses = corridor.length > 0;
  if (!crosses) failures++;
  console.log(`${crosses ? "ok" : "FAIL no-corridor"} route ${a} -> ${b}:`
    + ` cells=${path.length} len=${len.toFixed(1)}m corridorCells=${corridor.length}`
    + ` sample=${corridor.filter((_, i) => i % Math.max(1, Math.floor(corridor.length / 5)) === 0)
      .slice(0, 6).map(([x, z]) => `(${x.toFixed(2)},${z.toFixed(2)})`).join(" ")}`);
}
if (failures) { console.log(`${failures} route failure(s)`); process.exit(1); }
console.log("ok central main corridor: three team work areas互通");
