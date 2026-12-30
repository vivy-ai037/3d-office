// Deterministic Vivy door-crossing timeline: extracts the shipped
// door state machine + moveActor + updateVivyGlb from scene.ts and
// drives Vivy (the 19-bone third actor) through a real door piece in
// both directions at 30Hz, printing t / Vivy x,z / door id / leaf
// angle / doorReach / phase every 0.1s.
//
// This is a CODE-PATH simulation of the exact shipped functions, not
// live-page evidence: it proves stop-at-handle, reach ramp synced
// with the swing, crossing only at ~100deg, and latch-closed behind
// her. Live confirmation still needs a probe/device run; the page
// hook for that is window.__officeDoorLog() + __officeDoorDebug().
//
// Regression guarded: updateDoors must drive doorReach for ALL
// actors. When it only looped CEO/COO, Vivy stopped and the door
// opened but her doorReach stayed 0 and the model never reached.
//
// Recorder regression (2026-12-30, live log stuck at 1/5 'stand'):
// each phase must flush to the bridge IMMEDIATELY on emit (its own
// call, not an 800ms batch), peaks must flush when the leaf is fully
// open (not deferred until pass), and a failed/stale write must
// requeue + retry instead of dropping the phase. All of this is
// simulation of the shipped code — NOT live door-log evidence.
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(
  new URL("../client/src/office/scene.ts", import.meta.url), "utf8");
const doorBlock = src.slice(src.indexOf("var DOOR_FULL"),
  src.indexOf("window.__officeDoorDebug"));
const moveBlock = src.slice(src.indexOf("function moveActor"),
  src.indexOf("function poseActor"));
const vivyStart = src.indexOf("var VIVY_BONE_DEFS");
const pureEnd = src.indexOf("/* Convert Vivy's loaded mesh", vivyStart);
const updStart = src.indexOf("function updateVivyGlb");
const vivyEnd = src.indexOf("\n}\n\n\n/* ---------- autonomous behaviour", updStart);
if (!doorBlock.includes("updateDoors") || !moveBlock.includes("doorEngage")
  || vivyStart < 0 || pureEnd < 0 || updStart < 0 || vivyEnd < 0)
  throw new Error("extraction failed: door/move/vivy block not found");
const vivyBlock = src.slice(vivyStart, pureEnd)
  + src.slice(updStart, vivyEnd + 2);

function makeActor(x, z, speed) {
  return { g: { position: { x, y: 0, z, set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; } },
      rotation: { y: 0 } },
    queue: [], speed, vel: 0, moving: false, faceYaw: null,
    sitting: false, atDesk: false, seatLift: null };
}
let simNow = 0;
const holder = { position: { y: 0 }, rotation: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } } };
const actors = {
  ceo: makeActor(9, 9, 2.7),
  coo: makeActor(-9, 9, 2.5),
  vivy: makeActor(0.2, 2.4, 2.6),
};
const doorItem = { id: "vivy-evidence-door", kind: "door", x: 0, z: 0, w: 1, d: 0.5, rot: 0, hidden: false };
const leaf = { pivot: { rotation: { y: 0 }, position: { x: -0.42 } },
  flip: { scale: { x: 1 } }, dir: 1, leafW: 0.84, hingeX: -0.42, handle: null, flipped: false };
/* bridge capture: every immediate flush the recorder makes, with the
   door state at that instant (proves stand/peaks are not deferred) */
const capturedBatches = [];
const ctx = {
  actors,
  window: {
    __officeRecordDoorEvents(batch) {
      capturedBatches.push({
        events: batch.map((e) => ({ ...e })),
        doorState: ctx.doorGroupList?.[0]?.state ?? null,
      });
    },
  },
  performance: { now: () => simNow },
  bmItems: [doorItem],
  bmAddedGroups: { [doorItem.id]: { group: { userData: { doorLeaves: [leaf] } } } },
  builtinDoors: [], ceoRoomParts: [], coffeeRoomParts: [], pantryParts: [],
  office: { updateMatrixWorld() {} },
  THREE: { Vector3: class { getWorldPosition() {} },
    Euler: class { set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    Quaternion: class { setFromEuler(e) { this.e = e; } } },
  bmPointInRect(px, pz, c, pad) {
    const th = (c.rot || 0) * Math.PI / 180;
    const dx = px - c.x, dz = pz - c.z;
    const lx = dx * Math.cos(th) - dz * Math.sin(th);
    const lz = dx * Math.sin(th) + dz * Math.cos(th);
    return Math.abs(lx) <= c.w / 2 + pad && Math.abs(lz) <= c.d / 2 + pad;
  },
  charCollidePush() {},
  executeCharCommand() {},
  vivyGlb: { model: {}, bones: Object.fromEntries(
    ["hips","spine","chest","neck","head","shoulder_L","upperArm_L",
     "foreArm_L","hand_L","shoulder_R","upperArm_R","foreArm_R","hand_R",
     "thigh_L","shin_L","foot_L","thigh_R","shin_R","foot_R"]
     .map(n => { const bone = { rotation: { x: 0, y: 0, z: 0 } };
       bone.quaternion = { slerp(q, k) {
         bone.rotation.x += (q.e.x - bone.rotation.x) * k;
         bone.rotation.y += (q.e.y - bone.rotation.y) * k;
         bone.rotation.z += (q.e.z - bone.rotation.z) * k;
       } };
       return [n, bone]; })) },
  vivyGlbHolder: holder,
  vivyWaveUntil: 0, reduced: false,
  console,
};
vm.createContext(ctx);
vm.runInContext(doorBlock + "\n" + moveBlock + "\n" + vivyBlock, ctx);
ctx.doorSyncFromLayout();

const vivy = actors.vivy;
const grp = () => ctx.doorGroupList[0];
function leafSegDist() {
  const g = grp(); let min = 1e9;
  for (const L of g.leaves) {
    const dirx = g.u.x * L.dirSign * Math.cos(g.angle) + g.n.x * g.swingSide * Math.sin(g.angle);
    const dirz = g.u.z * L.dirSign * Math.cos(g.angle) + g.n.z * g.swingSide * Math.sin(g.angle);
    const tipx = L.hinge.x + dirx * L.leafW, tipz = L.hinge.z + dirz * L.leafW;
    const px = vivy.g.position.x, pz = vivy.g.position.z;
    const vx = tipx - L.hinge.x, vz = tipz - L.hinge.z;
    const tt = Math.max(0, Math.min(1,
      ((px - L.hinge.x) * vx + (pz - L.hinge.z) * vz) / (vx * vx + vz * vz)));
    min = Math.min(min, Math.hypot(px - (L.hinge.x + vx * tt), pz - (L.hinge.z + vz * tt)));
  }
  return min;
}

let failures = 0;
function check(name, cond, detail = "") {
  console.log(`${cond ? "ok" : "FAIL"} ${name} ${detail}`);
  if (!cond) failures++;
}

function runDirection(label, from, to, seconds) {
  const batchStart = capturedBatches.length;
  vivy.g.position.x = from[0]; vivy.g.position.z = from[1];
  vivy.queue = ctx.doorPlanInsert([from, to], [], vivy).slice(1);
  const t0 = simNow;
  const transitions = [];
  let lastState = grp().state;
  let standPos = null, standDrift = 0, reachPeak = 0, leanPeak = 0;
  let crossAngle = null, reachAtCross = null, prevZ = vivy.g.position.z;
  let minLeaf = 1e9, stoppedWhileOpening = false;
  console.log(`\nTIMELINE ${label} door=${grp().id} from=(${from}) to=(${to})`
    + " [code-path simulation, not live]");
  console.log("t(s)  vivy(x,z)        angleDeg doorReach armReachRx phase/state");
  const dt = 1 / 30;
  for (let tick = 0; tick < seconds / dt; tick++) {
    simNow += dt * 1000;
    ctx.updateDoors(dt);
    ctx.moveActor(vivy, dt);
    ctx.updateVivyGlb(dt, simNow / 1000);
    const g = grp();
    const phase = vivy.queue[0]?.door?.phase || "-";
    minLeaf = Math.min(minLeaf, leafSegDist());
    reachPeak = Math.max(reachPeak, vivy.doorReach || 0);
    if (!vivy.moving) leanPeak = Math.max(leanPeak, -ctx.vivyGlb.bones.upperArm_R.rotation.x);
    if (g.state === "opening") {
      if (!standPos) standPos = [vivy.g.position.x, vivy.g.position.z];
      standDrift = Math.max(standDrift, Math.hypot(
        vivy.g.position.x - standPos[0], vivy.g.position.z - standPos[1]));
      if (!vivy.moving) stoppedWhileOpening = true;
    }
    if (crossAngle === null
      && ((prevZ > 0 && vivy.g.position.z <= 0) || (prevZ < 0 && vivy.g.position.z >= 0))) {
      crossAngle = Math.round(g.angle * 180 / Math.PI);
      reachAtCross = vivy.doorReach || 0;
    }
    prevZ = vivy.g.position.z;
    if (g.state !== lastState) {
      transitions.push(`${lastState}->${g.state}`);
      console.log(`  >> t=${((simNow - t0) / 1000).toFixed(2)}s ${lastState}->${g.state}`
        + ` angle=${Math.round(g.angle * 180 / Math.PI)}deg`
        + ` vivy=(${vivy.g.position.x.toFixed(2)},${vivy.g.position.z.toFixed(2)})`
        + ` reach=${(vivy.doorReach || 0).toFixed(2)}`);
      lastState = g.state;
    }
    if (tick % 3 === 0) {
      console.log(`${((simNow - t0) / 1000).toFixed(2).padStart(5)}`
        + ` (${vivy.g.position.x.toFixed(2)},${vivy.g.position.z.toFixed(2)})`.padEnd(16)
        + `${String(Math.round(g.angle * 180 / Math.PI)).padStart(6)}`
        + `${(vivy.doorReach || 0).toFixed(2).padStart(10)}`
        + `${holder.rotation.x.toFixed(3).padStart(8)}  ${phase}/${g.state}`
        + `${vivy.moving ? " moving" : " stopped"}`);
    }
  }
  const g = grp();
  check(`${label}: transition order closed->opening->open->closing->closed`,
    JSON.stringify(transitions) === JSON.stringify(
      ["closed->opening", "opening->open", "open->closing", "closing->closed"]),
    transitions.join(" | "));
  check(`${label}: stopped at handle stand point while opening`,
    stoppedWhileOpening && standPos !== null && standDrift < 0.01,
    `stand=(${standPos?.map((v) => v.toFixed(2)).join(",")}) drift=${standDrift.toFixed(3)}m`);
  check(`${label}: doorReach ramps to handle (>0.9)`,
    reachPeak > 0.9, `reachPeak=${reachPeak.toFixed(2)}`);
  check(`${label}: right arm bone reaches with doorReach (>0.20 rad while stopped)`,
    leanPeak > 0.20, `armReachPeakRad=${leanPeak.toFixed(3)}`);
  check(`${label}: crossed only at ~100deg`,
    crossAngle !== null && crossAngle >= 95,
    `crossAngle=${crossAngle}deg reachAtCross=${reachAtCross?.toFixed(2)}`);
  check(`${label}: no leaf clipping`, minLeaf > 0.15,
    `minLeafDist=${minLeaf.toFixed(2)}m`);
  check(`${label}: latched closed behind her, reach released`,
    g.state === "closed" && g.angle === 0 && (vivy.doorReach || 0) < 0.05,
    `state=${g.state} angle=${Math.round(g.angle * 180 / Math.PI)}deg`
    + ` reach=${(vivy.doorReach || 0).toFixed(2)} vivy=(${vivy.g.position.x.toFixed(2)},${vivy.g.position.z.toFixed(2)})`);
  /* server door-log phases as flushed to the bridge by the same
     shipped code path: each phase its own immediate call (batch of
     1), stand before the leaf opens, peaks at fully-open (before
     pass), then pass, then closed — simulation, not live evidence */
  const batches = capturedBatches.slice(batchStart)
    .filter((b) => b.events.some((e) => e.actor === "vivy"));
  const evs = batches.flatMap((b) => b.events)
    .filter((e) => e.actor === "vivy");
  const seq = evs.map((e) => e.event);
  check(`${label}: door-log events stand/reach_peak/door_peak/pass/closed`,
    JSON.stringify(seq) === JSON.stringify(
      ["stand", "reach_peak", "door_peak", "pass", "closed"]),
    seq.join("->") + " " + evs.map((e) =>
      `${e.event}@(${e.x},${e.z}) reach=${e.doorReach} angle=${e.angleDeg}`).join(" | "));
  check(`${label}: each phase flushed immediately in its own call`,
    batches.length === 5 && batches.every((b) => b.events.length === 1),
    `calls=${batches.length} sizes=${batches.map((b) => b.events.length).join(",")}`);
  check(`${label}: stand flushed before leaf opens, peaks at fully-open before pass`,
    batches[0]?.doorState === "closed"
      && batches[1]?.doorState === "open"
      && batches[2]?.doorState === "open",
    `states=${batches.map((b) => b.doorState).join(",")}`);
  check(`${label}: recorder queue drained after crossing`,
    (ctx.doorEventQueue || []).length === 0,
    `queued=${(ctx.doorEventQueue || []).length}`);
  const rp = evs.find((e) => e.event === "reach_peak");
  const dp = evs.find((e) => e.event === "door_peak");
  check(`${label}: door-log peaks are real (reach>0.9, leaf ~100deg)`,
    !!rp && rp.doorReach > 0.9 && !!dp && dp.angleDeg >= 95,
    `reachPeak=${rp?.doorReach} doorPeak=${dp?.angleDeg}deg door=${dp?.doorId}`);
  return { transitions, reachPeak, crossAngle, minLeaf };
}

runDirection("dir1-south-to-north", [0.2, 2.4], [0.2, -2.4], 10);
runDirection("dir2-north-to-south", [0.2, -2.4], [0.2, 2.4], 10);

/* Isolated recorder test (simulation only): a rejected write and an
   ok:false (stale presence) write must requeue the phase and retry
   on the timer, and a later phase emitted meanwhile must queue
   behind it — order preserved, nothing dropped. */
{
  const recStart = src.indexOf("var doorEventQueue");
  const recEnd = src.indexOf("function doorSessionFlushPeaks");
  if (recStart < 0 || recEnd < 0) throw new Error("recorder extraction failed");
  const timers = [];
  const attempts = [];
  let call = 0;
  const rctx = {
    window: {
      __officeRecordDoorEvents(batch) {
        attempts.push(batch.map((e) => e.event));
        call++;
        if (call === 1) return Promise.reject(new Error("network down"));
        if (call === 2) return Promise.resolve({ ok: false, recorded: 0 });
        return Promise.resolve({ ok: true, recorded: batch.length });
      },
    },
    setTimeout(fn) { timers.push(fn); return timers.length; },
    console,
  };
  vm.createContext(rctx);
  vm.runInContext(src.slice(recStart, recEnd), rctx);
  const actor = { who: "vivy", doorReach: 0.5, g: { position: { x: 1, z: 2 } } };
  const grp = { id: "sim-door", angle: 0 };
  rctx.doorEmit(actor, "stand", grp);
  rctx.doorEmit(actor, "reach_peak", grp); // queued behind in-flight stand
  await Promise.resolve(); await Promise.resolve();
  check("recorder: failed stand requeued, later phase held behind it",
    rctx.doorEventQueue.map((e) => e.event).join(",") === "stand,reach_peak"
      && timers.length === 1,
    `queue=${rctx.doorEventQueue.map((e) => e.event).join(",")} timers=${timers.length}`);
  timers.shift()(); // retry: ok:false this time
  await Promise.resolve(); await Promise.resolve();
  check("recorder: ok:false (stale presence) requeues again",
    rctx.doorEventQueue.map((e) => e.event).join(",") === "stand,reach_peak"
      && timers.length === 1,
    `attempts=${JSON.stringify(attempts)}`);
  timers.shift()(); // retry: success, then reach_peak flushes next
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  check("recorder: retry delivers stand then reach_peak in order, queue empty",
    JSON.stringify(attempts) === JSON.stringify(
      [["stand"], ["stand", "reach_peak"], ["stand", "reach_peak"]])
      && rctx.doorEventQueue.length === 0,
    `attempts=${JSON.stringify(attempts)} queue=${rctx.doorEventQueue.length}`);
}

console.log(failures ? `\n${failures} FAILURES` : "\nall Vivy door timeline checks passed");
process.exit(failures ? 1 : 0);
