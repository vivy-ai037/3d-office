// Deterministic door-system check: extracts the door state machine +
// moveActor from scene.ts and simulates CEO/COO door interactions
// with stub actors. Run: node scripts/check-door-system.mjs
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(
  new URL("../client/src/office/scene.ts", import.meta.url), "utf8");
const doorBlock = src.slice(src.indexOf("var DOOR_FULL"),
  src.indexOf("window.__officeDoorDebug"));
const moveBlock = src.slice(src.indexOf("function moveActor"),
  src.indexOf("function poseActor"));
if (!doorBlock.includes("updateDoors") || !moveBlock.includes("doorEngage"))
  throw new Error("extraction failed: door block not found");

function makeActor(x, z) {
  return { g: { position: { x, z, set(nx, nz) { this.x = nx; this.z = nz; } }, rotation: { y: 0 } },
    queue: [], speed: 2.6, vel: 0, moving: false, faceYaw: null,
    sitting: false, atDesk: false };
}
let simNow = 0;
function makeWorld(doorItem, leaves) {
  const actors = { ceo: makeActor(0, 0), coo: makeActor(0, 0),
    vivy: makeActor(9, -9) };
  const ctx = {
    actors, window: {}, performance: { now: () => simNow },
    bmItems: [doorItem],
    bmAddedGroups: { [doorItem.id]: { group: { userData: { doorLeaves: leaves } } } },
    builtinDoors: [], ceoRoomParts: [], coffeeRoomParts: [], pantryParts: [],
    office: { updateMatrixWorld() {} },
    THREE: { Vector3: class { getWorldPosition() {} } },
    bmPointInRect(px, pz, c, pad) {
      const th = (c.rot || 0) * Math.PI / 180;
      const dx = px - c.x, dz = pz - c.z;
      const lx = dx * Math.cos(th) - dz * Math.sin(th);
      const lz = dx * Math.sin(th) + dz * Math.cos(th);
      return Math.abs(lx) <= c.w / 2 + pad && Math.abs(lz) <= c.d / 2 + pad;
    },
    charCollidePush() {},
    executeCharCommand() {},
    // gender routing imports (characterGender.js) referenced by the
    // extracted door block; stub with the real rule (Vivy female).
    getCharacterGender: ({ id }) => (id === "vivy" ? "female" : "male"),
    chooseToiletDestination: () => null,
    console,
  };
  vm.createContext(ctx);
  vm.runInContext(doorBlock + "\n" + moveBlock, ctx);
  ctx.doorSyncFromLayout();
  return ctx;
}
function leaf(dir, hingeX, leafW) {
  return { pivot: { rotation: { y: 0 }, position: { x: hingeX } },
    flip: { scale: { x: 1 } }, dir, leafW, hingeX, handle: null,
    flipped: false };
}
function plan(ctx, actor, from, to) {
  actor.g.position.x = from[0]; actor.g.position.z = from[1];
  actor.queue = ctx.doorPlanInsert([from, to], [], actor).slice(1);
}
function step(ctx, seconds, onTick) {
  const dt = 1 / 30;
  for (let t = 0; t < seconds; t += dt) {
    simNow += dt * 1000;
    ctx.updateDoors(dt);
    ctx.moveActor(ctx.actors.ceo, dt);
    ctx.moveActor(ctx.actors.coo, dt);
    ctx.moveActor(ctx.actors.vivy, dt);
    if (onTick) onTick(t);
  }
}
function leafSegDist(ctx, actor) {
  // distance from actor to each current leaf segment (hinge -> tip)
  const grp = ctx.doorGroupList[0];
  let min = 1e9;
  for (const L of grp.leaves) {
    const ang = grp.angle, swing = grp.swingSide;
    const dirx = grp.u.x * L.dirSign * Math.cos(ang)
      + grp.n.x * swing * Math.sin(ang);
    const dirz = grp.u.z * L.dirSign * Math.cos(ang)
      + grp.n.z * swing * Math.sin(ang);
    const tipx = L.hinge.x + dirx * L.leafW, tipz = L.hinge.z + dirz * L.leafW;
    const px = actor.g.position.x, pz = actor.g.position.z;
    const vx = tipx - L.hinge.x, vz = tipz - L.hinge.z;
    const tt = Math.max(0, Math.min(1,
      ((px - L.hinge.x) * vx + (pz - L.hinge.z) * vz) / (vx * vx + vz * vz)));
    min = Math.min(min, Math.hypot(px - (L.hinge.x + vx * tt),
      pz - (L.hinge.z + vz * tt)));
  }
  return min;
}
let failures = 0;
function check(name, cond, detail = "") {
  console.log(`${cond ? "ok" : "FAIL"} ${name} ${detail}`);
  if (!cond) failures++;
}
// Leaf access that names the real problem instead of throwing
// "g.leaves[1] undefined" (2026-12-30): a double/pair scenario whose
// group came back single-leaf is a grouping failure, reported as a
// failed check with the actual leaf count, and the rest of the
// scenarios still run. Single doors assert exactly 1 leaf, double
// and paired doors exactly 2 — neither is assumed.
function leafAngle(g, i, scenario) {
  const leaf = g && g.leaves && g.leaves[i];
  if (!leaf) {
    check(`${scenario}: leaf ${i} exists`, false,
      `group leaves=${g && g.leaves ? g.leaves.length : "none"}`
      + ` double=${g ? g.double : "?"}`);
    return 0;
  }
  return Math.abs(leaf.pivot.rotation.y);
}
function checkLeafCount(g, expected, scenario) {
  check(`${scenario}: ${expected} leaf/leaves`,
    !!g && Array.isArray(g.leaves) && g.leaves.length === expected,
    `leaves=${g && g.leaves ? g.leaves.length : "none"}`);
}

// 1. Opposite directions, simultaneous: queue, no clipping, both pass,
//    door opens ~100deg before first crossing, closes at the end.
{
  const ctx = makeWorld(
    { id: "d1", kind: "door", x: 0, z: 0, w: 1, d: 0.5, rot: 0, hidden: false },
    [leaf(1, -0.42, 0.84)]);
  const A = ctx.actors.ceo, B = ctx.actors.coo;
  checkLeafCount(ctx.doorGroupList[0], 1, "opposite (single)");
  plan(ctx, A, [0.2, 2.2], [0.2, -2.2]);
  plan(ctx, B, [-0.2, -2.2], [-0.2, 2.2]);
  let maxAngle = 0, angleAtCrossA = null, angleAtCrossB = null, minLeaf = 1e9;
  let prevAz = A.g.position.z, prevBz = B.g.position.z;
  step(ctx, 14, () => {
    const g = ctx.doorGroupList[0];
    maxAngle = Math.max(maxAngle, g.angle);
    if (angleAtCrossA === null && prevAz > 0 && A.g.position.z <= 0)
      angleAtCrossA = g.angle;
    if (angleAtCrossB === null && prevBz < 0 && B.g.position.z >= 0)
      angleAtCrossB = g.angle;
    prevAz = A.g.position.z; prevBz = B.g.position.z;
    minLeaf = Math.min(minLeaf, leafSegDist(ctx, A), leafSegDist(ctx, B));
  });
  const g = ctx.doorGroupList[0];
  check("opposite: both crossed", A.g.position.z < -1.8 && B.g.position.z > 1.8,
    `A z=${A.g.position.z.toFixed(2)} B z=${B.g.position.z.toFixed(2)}`);
  check("opposite: opened ~100deg", maxAngle > 1.7,
    `max=${Math.round(maxAngle * 180 / Math.PI)}deg`);
  check("opposite: fully open before crossing",
    angleAtCrossA > 1.6 && angleAtCrossB > 1.6,
    `A=${angleAtCrossA?.toFixed(2)} B=${angleAtCrossB?.toFixed(2)}`);
  check("opposite: no leaf clipping", minLeaf > 0.15,
    `minLeafDist=${minLeaf.toFixed(2)}`);
  check("opposite: closed at end", g.state === "closed" && g.angle === 0,
    `state=${g.state}`);
}

// 2. Same direction queue: follower follows through / reopens, both pass.
{
  const ctx = makeWorld(
    { id: "d1", kind: "door", x: 0, z: 0, w: 1, d: 0.5, rot: 0, hidden: false },
    [leaf(1, -0.42, 0.84)]);
  const A = ctx.actors.ceo, B = ctx.actors.coo;
  plan(ctx, A, [0.2, 1.6], [0.2, -2.2]);
  plan(ctx, B, [0.2, 2.8], [-0.6, -2.2]);
  let minLeaf = 1e9, minGap = 1e9;
  step(ctx, 14, () => {
    minLeaf = Math.min(minLeaf, leafSegDist(ctx, A), leafSegDist(ctx, B));
    minGap = Math.min(minGap, Math.hypot(
      A.g.position.x - B.g.position.x, A.g.position.z - B.g.position.z));
  });
  const g = ctx.doorGroupList[0];
  check("same-dir: both crossed", A.g.position.z < -1.8 && B.g.position.z < -1.8,
    `A z=${A.g.position.z.toFixed(2)} B z=${B.g.position.z.toFixed(2)}`);
  check("same-dir: no leaf clipping", minLeaf > 0.15,
    `minLeafDist=${minLeaf.toFixed(2)}`);
  check("same-dir: queued not overlapping", minGap > 0.3,
    `minGap=${minGap.toFixed(2)}`);
  check("same-dir: closed at end", g.state === "closed", `state=${g.state}`);
}

// 3. Wide double door: both leaves swing, character passes, closes.
{
  const ctx = makeWorld(
    { id: "d2", kind: "door", x: 0, z: 0, w: 2, d: 0.5, rot: 0, hidden: false },
    [leaf(1, -0.92, 0.92), leaf(-1, 0.92, 0.92)]);
  const A = ctx.actors.ceo;
  ctx.actors.coo.g.position.set(9, 9);
  plan(ctx, A, [0, 2.2], [0, -2.2]);
  checkLeafCount(ctx.doorGroupList[0], 2, "double/pair");
  let maxL = 0, maxR = 0;
  step(ctx, 10, () => {
    const g = ctx.doorGroupList[0];
    maxL = Math.max(maxL, leafAngle(g, 0, "double/pair"));
    maxR = Math.max(maxR, leafAngle(g, 1, "double/pair"));
  });
  const g = ctx.doorGroupList[0];
  check("double: both leaves ~100deg", maxL > 1.7 && maxR > 1.7,
    `L=${Math.round(maxL * 180 / Math.PI)} R=${Math.round(maxR * 180 / Math.PI)}`);
  check("double: crossed + closed",
    A.g.position.z < -1.8 && g.state === "closed",
    `z=${A.g.position.z.toFixed(2)} state=${g.state}`);
  check("double: flagged double", g.double === true);
}

// 4. Timeout reset: opener abandons mid-open (new command), door closes.
{
  const ctx = makeWorld(
    { id: "d1", kind: "door", x: 0, z: 0, w: 1, d: 0.5, rot: 0, hidden: false },
    [leaf(1, -0.42, 0.84)]);
  const A = ctx.actors.ceo;
  ctx.actors.coo.g.position.set(9, 9);
  plan(ctx, A, [0.2, 1.2], [0.2, -2.2]);
  step(ctx, 1.6); // reach stand point, door opening/open
  const g = ctx.doorGroupList[0];
  const wasOpen = g.angle > 0.5;
  A.queue = []; A.g.position.set(6, 6); // command changed: walks away
  step(ctx, 6);
  check("timeout: was opening", wasOpen, `angle was >0.5`);
  check("timeout: reset closed", g.state === "closed" && g.angle === 0,
    `state=${g.state} angle=${g.angle.toFixed(2)}`);
}

// 5. Never close on a person standing in the doorway.
{
  const ctx = makeWorld(
    { id: "d1", kind: "door", x: 0, z: 0, w: 1, d: 0.5, rot: 0, hidden: false },
    [leaf(1, -0.42, 0.84)]);
  const A = ctx.actors.ceo, B = ctx.actors.coo;
  plan(ctx, A, [0.2, 1.8], [0.2, -2.2]);
  B.g.position.set(9, 9);
  // B steps into the doorway just as A finishes passing
  let placed = false, heldOpen = false;
  step(ctx, 8, () => {
    const g = ctx.doorGroupList[0];
    if (!placed && A.g.position.z < -0.9) {
      B.g.position.set(0, 0); B.queue = []; placed = true;
    }
    if (placed && g.state === "open" && g.angle > 1.6) heldOpen = true;
  });
  const g = ctx.doorGroupList[0];
  check("no-close-on-person: held open", heldOpen && g.state !== "closed",
    `state=${g.state} angle=${g.angle.toFixed(2)}`);
  B.g.position.set(9, 9);
  step(ctx, 5);
  check("no-close-on-person: closes after clear", g.state === "closed",
    `state=${g.state}`);
}


// 6. Adjacent door pair = double door: right leaf mirrors (hinge outer,
//    handles at seam), both leaves swing together.
{
  const leavesA = [leaf(1, -0.42, 0.84)], leavesB = [leaf(1, -0.42, 0.84)];
  const ctx = makeWorld(
    { id: "da", kind: "door", x: -0.5, z: 0, w: 1, d: 0.5, rot: 0, hidden: false },
    leavesA);
  ctx.bmItems.push({ id: "db", kind: "door", x: 0.5, z: 0, w: 1, d: 0.5, rot: 0, hidden: false });
  ctx.bmAddedGroups.db = { group: { userData: { doorLeaves: leavesB } } };
  ctx.doorSyncFromLayout();
  const A = ctx.actors.ceo;
  ctx.actors.coo.g.position.set(9, 9);
  plan(ctx, A, [0, 2.2], [0, -2.2]);
  checkLeafCount(ctx.doorGroupList[0], 2, "double/pair");
  let maxL = 0, maxR = 0;
  step(ctx, 10, () => {
    const g = ctx.doorGroupList[0];
    maxL = Math.max(maxL, leafAngle(g, 0, "double/pair"));
    maxR = Math.max(maxR, leafAngle(g, 1, "double/pair"));
  });
  const g = ctx.doorGroupList[0];
  check("pair: one double group", ctx.doorGroupList.length === 1 && g.double,
    `groups=${ctx.doorGroupList.length}`);
  check("pair: right leaf mirrored", leavesB[0].flipped === true
    && leavesB[0].pivot.position.x > 0);
  check("pair: both leaves ~100deg", maxL > 1.7 && maxR > 1.7,
    `L=${Math.round(maxL * 180 / Math.PI)} R=${Math.round(maxR * 180 / Math.PI)}`);
  check("pair: crossed + closed", A.g.position.z < -1.8 && g.state === "closed",
    `z=${A.g.position.z.toFixed(2)} state=${g.state}`);
}

// 7. Far arc blocked by furniture: leaf swings toward the opener and
//    the character steps back into the hinge pocket, clear of the arc.
{
  const ctx = makeWorld(
    { id: "d1", kind: "door", x: 0, z: 0, w: 1, d: 0.5, rot: 0, hidden: false },
    [leaf(1, -0.42, 0.84)]);
  const A = ctx.actors.ceo;
  ctx.actors.coo.g.position.set(9, 9);
  const colliders = [{ id: "sofa", x: 0, z: -1.0, w: 2.2, d: 0.9, rot: 0 }];
  A.g.position.set(0.2, 2.2);
  A.queue = ctx.doorPlanInsert([[0.2, 2.2], [0.2, -2.6]], colliders, A).slice(1);
  const swing = A.queue[0].door.swing;
  let minLeaf = 1e9, sawYield = false;
  step(ctx, 12, () => {
    minLeaf = Math.min(minLeaf, leafSegDist(ctx, A));
    if (A.queue[0]?.door?.phase === "yield") sawYield = true;
  });
  const g = ctx.doorGroupList[0];
  check("toward-swing: chosen when far arc blocked", swing === 1,
    `swing=${swing}`);
  check("toward-swing: stepped back to pocket", sawYield);
  check("toward-swing: no leaf clipping", minLeaf > 0.15,
    `minLeafDist=${minLeaf.toFixed(2)}`);
  check("toward-swing: crossed + closed",
    A.g.position.z < -2.2 && g.state === "closed",
    `z=${A.g.position.z.toFixed(2)} state=${g.state}`);
}

// 8. Evidence log: one character through a real door in BOTH
//    directions sequentially, printing every state transition with
//    sim timestamp, leaf angle and CEO/COO world coordinates, plus
//    angle samples while opening/closing. Asserts the full
//    closed->opening->open->closing->closed order each way, that the
//    character is stopped at the handle stand point when opening
//    starts (reach ramping), and that crossing happens only at
//    ~100deg with no leaf clipping.
{
  const ctx = makeWorld(
    { id: "evidence-door", kind: "door", x: 0, z: 0, w: 1, d: 0.5, rot: 0, hidden: false },
    [leaf(1, -0.42, 0.84)]);
  const A = ctx.actors.ceo, B = ctx.actors.coo;
  B.g.position.set(9, 9);
  const t0 = simNow;
  const transitions = [];
  let lastState = ctx.doorGroupList[0].state, minLeaf = 1e9;
  let crossAngles = [], prevZ = null, standAtOpening = [];
  function loggedStep(seconds, label) {
    const dt = 1 / 30;
    for (let t = 0; t < seconds; t += dt) {
      simNow += dt * 1000;
      ctx.updateDoors(dt);
      ctx.moveActor(A, dt);
      ctx.moveActor(B, dt);
      const g = ctx.doorGroupList[0];
      minLeaf = Math.min(minLeaf, leafSegDist(ctx, A));
      if (prevZ !== null && ((prevZ > 0 && A.g.position.z <= 0)
          || (prevZ < 0 && A.g.position.z >= 0)))
        crossAngles.push(Math.round(g.angle * 180 / Math.PI));
      prevZ = A.g.position.z;
      if (g.state !== lastState) {
        const line = `EVIDENCE ${label} t=${((simNow - t0) / 1000).toFixed(2)}s`
          + ` door=${g.id} ${lastState}->${g.state}`
          + ` angle=${Math.round(g.angle * 180 / Math.PI)}deg`
          + ` ceo=(${A.g.position.x.toFixed(2)},${A.g.position.z.toFixed(2)})`
          + ` coo=(${B.g.position.x.toFixed(2)},${B.g.position.z.toFixed(2)})`
          + ` reach=${(A.doorReach || 0).toFixed(2)}`;
        console.log(line);
        transitions.push(`${label}:${lastState}->${g.state}`);
        if (g.state === "opening")
          standAtOpening.push(Math.hypot(A.g.position.x - 0.18,
            Math.abs(A.g.position.z) - 0.62));
        lastState = g.state;
      }
      if ((g.state === "opening" || g.state === "closing")
          && Math.round(simNow) % 250 < 34)
        console.log(`EVIDENCE ${label} t=${((simNow - t0) / 1000).toFixed(2)}s`
          + ` door=${g.id} state=${g.state}`
          + ` angle=${Math.round(g.angle * 180 / Math.PI)}deg`
          + ` ceo=(${A.g.position.x.toFixed(2)},${A.g.position.z.toFixed(2)})`);
    }
  }
  plan(ctx, A, [0.2, 2.4], [0.2, -2.4]);       // south -> north
  loggedStep(10, "dir1-south-to-north");
  plan(ctx, A, [0.2, -2.4], [0.2, 2.4]);       // north -> south (back)
  loggedStep(10, "dir2-north-to-south");
  const want = ["dir1-south-to-north:closed->opening",
    "dir1-south-to-north:opening->open",
    "dir1-south-to-north:open->closing",
    "dir1-south-to-north:closing->closed",
    "dir2-north-to-south:closed->opening",
    "dir2-north-to-south:opening->open",
    "dir2-north-to-south:open->closing",
    "dir2-north-to-south:closing->closed"];
  check("evidence: bidirectional transition order",
    JSON.stringify(transitions) === JSON.stringify(want),
    transitions.join(" | "));
  check("evidence: stopped at handle stand point when opening starts",
    standAtOpening.length === 2 && standAtOpening.every((d) => d < 0.35),
    `standDist=${standAtOpening.map((d) => d.toFixed(2)).join(",")}`);
  check("evidence: crossed only at ~100deg both ways",
    crossAngles.length === 2 && crossAngles.every((a) => a >= 95),
    `crossAngles=${crossAngles.join(",")}deg`);
  check("evidence: no leaf clipping either direction", minLeaf > 0.15,
    `minLeafDist=${minLeaf.toFixed(2)}`);
  check("evidence: back on south side, door closed",
    A.g.position.z > 1.8 && ctx.doorGroupList[0].state === "closed",
    `z=${A.g.position.z.toFixed(2)} state=${ctx.doorGroupList[0].state}`);
}

// 9. Placed-door registration + five-phase recorder at the real v3
//    coordinates (2026-12-30, CEO consensus): the saved scene's placed
//    door pieces (vivy-door-s etc.) must ALL register in the door
//    system — not only built-in room doors — and Vivy crossing
//    vivy-door-s corridor->room must emit stand/reach_peak/door_peak/
//    pass/closed through the recorder bridge, each flushed at once.
//    Simulation of shipped code, NOT live-page evidence.
{
  const placed = [
    { id: "vivy-door-s", kind: "door", x: -1, z: -7.75, w: 1, d: 0.5, rot: 0, hidden: false },
    { id: "vivy-rest-door", kind: "door", x: 5, z: -7.75, w: 1, d: 0.5, rot: 0, hidden: false },
    { id: "ceo-door-s", kind: "door", x: -12, z: -7.75, w: 1, d: 0.5, rot: 0, hidden: false },
    { id: "coo-door-s", kind: "door", x: 11, z: -7.75, w: 1, d: 0.5, rot: 0, hidden: false },
  ];
  const actors = { ceo: makeActor(9, 9), coo: makeActor(-9, 9),
    vivy: makeActor(-1, -6) };
  const recorded = [];
  const ctx = {
    actors, performance: { now: () => simNow },
    window: { __officeRecordDoorEvents: (batch) => {
      recorded.push(...batch); return { ok: true }; } },
    bmItems: placed,
    bmAddedGroups: Object.fromEntries(placed.map((d) => [d.id,
      { group: { userData: { doorLeaves: [leaf(1, -0.42, 0.84)] } } }])),
    builtinDoors: [], ceoRoomParts: [], coffeeRoomParts: [], pantryParts: [],
    office: { updateMatrixWorld() {} },
    THREE: { Vector3: class { getWorldPosition() {} } },
    bmPointInRect: () => false,
    charCollidePush() {}, executeCharCommand() {}, console,
    getCharacterGender: ({ id }) => (id === "vivy" ? "female" : "male"),
    chooseToiletDestination: () => null,
    setTimeout, document: undefined,
  };
  vm.createContext(ctx);
  vm.runInContext(doorBlock + "\n" + moveBlock, ctx);
  ctx.doorSyncFromLayout();
  const ids = ctx.doorGroupList.map((g) => g.id).sort();
  check("placed doors: all 4 register (not builtin-only)",
    ctx.doorGroupList.length === 4
      && JSON.stringify(ids) === JSON.stringify(
        ["ceo-door-s", "coo-door-s", "vivy-door-s", "vivy-rest-door"]),
    `registered=${ctx.doorGroupList.length} ids=${ids.join(",")}`);
  const V = actors.vivy;
  plan(ctx, V, [-1, -6], [-1, -9.5]); // corridor -> Vivy captain room
  check("placed doors: crossing vivy-door-s splices door waypoints",
    V.queue.some((pt) => pt.door && pt.door.gid === "vivy-door-s"),
    `queue=${V.queue.map((pt) => pt.door ? pt.door.phase : "walk").join(",")}`);
  step(ctx, 12);
  const phases = recorded.filter((e) => e.actor === "vivy")
    .map((e) => e.event);
  check("placed doors: Vivy five phases recorded in order",
    JSON.stringify(phases) === JSON.stringify(
      ["stand", "reach_peak", "door_peak", "pass", "closed"]),
    recorded.map((e) => `${e.event}@(${e.x},${e.z}) reach=${e.doorReach}`
      + ` angle=${e.angleDeg} door=${e.doorId}`).join(" | "));
  check("placed doors: Vivy inside room, door latched closed",
    V.g.position.z < -9 && ctx.doorGroups["vivy-door-s"].state === "closed",
    `vivy=(${V.g.position.x.toFixed(2)},${V.g.position.z.toFixed(2)})`);
}

console.log(failures ? `\n${failures} FAILURES` : "\nall door checks passed");
process.exit(failures ? 1 : 0);
