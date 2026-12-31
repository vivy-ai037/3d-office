// Deterministic guardrails for the owner's 2026-12-30 three fixes:
// 1) no bottom-left texVersion debug block (the "1024" overlay),
// 2) Vivy arm directions copy the COO rig (parsed from the real
//    coo-rigged.glb clips, FK-compared against vivyPoseAngles),
// 3) Vivy pink nameplate deleted outright (owner 2026-12-30,
// supersedes the earlier normal-size fix): no creation, no HUD
// entry, no redraw — dock nameplate and quota bar untouched.
// Real error UI (charError banner + retry) must stay.
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const scene = read("client/src/office/scene.ts");
const markup = read("client/src/office/markup.ts");
const css = read("client/src/office/office.css");
let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}

// --- 1) debug overlay gone, error banner kept ---
check("no texVersion element in markup", !markup.includes("texVersion"));
check("no texVersion CSS", !css.includes("texVersion"));
check("no tex badge UI code in scene",
  !scene.includes("updateTexBadge") && !scene.includes("getElementById('texVersion')"));
check("real GLB error banner kept",
  markup.includes('id=\\"charError\\"') && markup.includes('id=\\"charErrorRetry\\"'));

// --- 3) pink nameplate deleted, quota bar kept ---
check("no vivySign code anywhere in scene",
  !scene.includes("vivySign") && !scene.includes("vivyName"));
check("no pink nameplate creation",
  !scene.includes("nameSprite('Vivy'"));
check("quota bars still the only overhead HUD",
  scene.includes("{who:'vivy',sp:vivyQuota}")
  && scene.includes("vivyRoot.add(vivyQuota)"));

// --- 2) COO clip values from the real GLB ---
const glb = readFileSync(new URL("client/src/assets/coo-rigged.glb", root));
const jsonLen = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8"));
let bin = null, off = 20 + jsonLen;
while (off < glb.length) {
  const len = glb.readUInt32LE(off), type = glb.subarray(off + 4, off + 8).toString();
  if (type === "BIN\0") bin = glb.subarray(off + 8, off + 8 + len);
  off += 8 + len;
}
function accessor(i) {
  const a = gltf.accessors[i], bv = gltf.bufferViews[a.bufferView];
  const n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
  const stride = bv.byteStride || 4 * n;
  const base = (bv.byteOffset || 0) + (a.byteOffset || 0);
  return Array.from({ length: a.count }, (_, k) =>
    Array.from({ length: n }, (_, c) => bin.readFloatLE(base + k * stride + c * 4)));
}
function eulerDeg([x, y, z, w]) {
  const m02 = 2 * (x * z + y * w), m12 = 2 * (y * z - x * w), m22 = 1 - 2 * (x * x + y * y);
  const m01 = 2 * (x * y - z * w), m00 = 1 - 2 * (y * y + z * z);
  const d = 180 / Math.PI;
  return [Math.atan2(-m12, m22) * d, Math.asin(Math.max(-1, Math.min(1, m02))) * d,
    Math.atan2(-m01, m00) * d];
}
function clipEuler(clip, node) {
  const anim = gltf.animations.find((a) => a.name === clip);
  const ch = anim.channels.find((c) =>
    gltf.nodes[c.target.node].name === node && c.target.path === "rotation");
  return accessor(anim.samplers[ch.sampler].output).map(eulerDeg);
}
const cooIdleUa = clipEuler("idle", "upperArm_L")[0];
const cooIdleFa = clipEuler("idle", "foreArm_L")[0];
const cooIdleHa = clipEuler("idle", "hand_L")[0];
const cooWalkUaX = clipEuler("walk", "upperArm_L").map((e) => e[0]);
const cooSitUa = clipEuler("sit", "upperArm_L")[0];
console.log(`COO idle upperArm_L euler=${cooIdleUa.map((v) => v.toFixed(1))} foreArm_L=${cooIdleFa.map((v) => v.toFixed(1))} hand_L=${cooIdleHa.map((v) => v.toFixed(1))}`);
console.log(`COO walk upperArm_L x range=${Math.min(...cooWalkUaX).toFixed(1)}..${Math.max(...cooWalkUaX).toFixed(1)} sit upperArm_L=${cooSitUa.map((v) => v.toFixed(1))}`);
check("COO idle upperArm z=-72 (16deg out hang)", Math.abs(cooIdleUa[2] + 72) < 1);
check("COO walk swing +-16deg",
  Math.abs(Math.max(...cooWalkUaX) - 16) < 1 && Math.abs(Math.min(...cooWalkUaX) + 16) < 1);
check("COO sit upperArm x=-26 z=-64",
  Math.abs(cooSitUa[0] + 26) < 1 && Math.abs(cooSitUa[2] + 64) < 1);
check("COO has no shoulder bone (Vivy shoulder maps to neutral)",
  !gltf.nodes.some((n) => /shoulder/.test(n.name || "")));

// --- Vivy FK segment directions vs COO ---
const b0 = scene.indexOf("var VIVY_BONE_DEFS");
const b1 = scene.indexOf("/* Convert Vivy's loaded mesh", b0);
const pure = new Function(scene.slice(b0, b1)
  + "\nreturn {VIVY_BONE_DEFS, vivyJointPositions, vivyPoseAngles};")();
const bounds = { minX: -0.4632, maxX: 0.4558, minY: 0, maxY: 1.1418, minZ: -0.2388, maxZ: 0.2601 };
const joints = pure.vivyJointPositions(bounds);
const Rx = (a) => [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)];
const Ry = (a) => [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
const Rz = (a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
const mul3 = (A, B) => { const C = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++)
    C[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
  return C; };
const mv3 = (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2],
  A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]];
function fk(angles) {
  const world = {};
  for (const d of pure.VIVY_BONE_DEFS) {
    const j = joints[d.name], e = angles[d.name] || [0, 0, 0];
    const Rl = mul3(Rx(e[0]), mul3(Ry(e[1]), Rz(e[2])));
    if (!d.parent) world[d.name] = { R: Rl, p: [j.x, j.y, j.z] };
    else {
      const pw = world[d.parent], pj = joints[d.parent];
      const o = mv3(pw.R, [j.x - pj.x, j.y - pj.y, j.z - pj.z]);
      world[d.name] = { R: mul3(pw.R, Rl), p: [pw.p[0] + o[0], pw.p[1] + o[1], pw.p[2] + o[2]] };
    }
  }
  return world;
}
const outFwd = (a, b) => [
  Math.atan2(Math.abs(b[0] - a[0]), -(b[1] - a[1])) * 180 / Math.PI,
  Math.atan2(b[2] - a[2], -(b[1] - a[1])) * 180 / Math.PI];
const idle = fk(pure.vivyPoseAngles({ t: 0 }).angles);
const [iUaOut, iUaFwd] = outFwd(idle.upperArm_L.p, idle.foreArm_L.p);
const [iFaOut, iFaFwd] = outFwd(idle.foreArm_L.p, idle.hand_L.p);
console.log(`Vivy idle upper out=${iUaOut.toFixed(1)} fwd=${iUaFwd.toFixed(1)} fore out=${iFaOut.toFixed(1)} fwd=${iFaFwd.toFixed(1)} hand=${idle.hand_L.p.map((v) => v.toFixed(3))} (COO upper 16.1/0 fore 16.8/0 hand |x|0.192 y0.282)`);
check("Vivy idle arm direction matches COO (out 16+-2, fwd 0+-3)",
  Math.abs(iUaOut - 16.1) < 2 && Math.abs(iFaOut - 16.8) < 2
  && Math.abs(iUaFwd) < 3 && Math.abs(iFaFwd) < 3);
const walkPose = pure.vivyPoseAngles({ moving: true, phase: Math.PI / 2, t: 0 });
const swingDeg = (walkPose.angles.upperArm_L[0] - walkPose.angles.upperArm_R[0]) / 2 * 180 / Math.PI;
console.log(`Vivy walk swing amplitude=${swingDeg.toFixed(1)}deg (COO 16)`);
check("Vivy walk swing matches COO 16deg", Math.abs(swingDeg - 16) < 1);
for (const [label, pose] of [["sitDesk", pure.vivyPoseAngles({ sitting: true, atDesk: true, t: 0 })],
  ["sitLap", pure.vivyPoseAngles({ sitting: true, atDesk: false, t: 0 })]]) {
  const w = fk(pose.angles);
  const [, fwd] = outFwd(w.upperArm_L.p, w.foreArm_L.p);
  console.log(`Vivy ${label} upper fwd=${fwd.toFixed(1)} elbow=${w.foreArm_L.p.map((v) => v.toFixed(3))} hand=${w.hand_L.p.map((v) => v.toFixed(3))} (COO sit fwd 26, out reduced for armrests)`);
  // Corrected skeleton (2026-12-31): desk upper fwd 31.1deg
  // (typing reach), leisure lap 11.6deg (leaned back); hands stay
  // inside armrests either way.
  const fwdBand = label === "sitDesk" ? [26, 36] : [8, 16];
  check(`Vivy ${label} forward tilt, hands inside armrests`,
    fwd > fwdBand[0] && fwd < fwdBand[1] && Math.abs(w.hand_L.p[0]) < 0.128
    && Math.abs(w.foreArm_L.p[0]) < 0.21 && w.hand_L.p[2] > 0.14);
}

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("ok owner fixes 2026-12-30: no debug overlay, COO arm directions, pink nameplate deleted");
