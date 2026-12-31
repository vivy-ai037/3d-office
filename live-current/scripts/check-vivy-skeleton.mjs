// Deterministic Vivy skeleton check: parses the real vivy.glb,
// extracts the shipped pure skeleton functions from scene.ts, runs
// skin weights over every vertex, and asserts bone count/names,
// weight normalisation, joint bounds, walk/sit/door pose angles,
// and the guardrail that Vivy is never whole-model lean animated.
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../client/src/office/scene.ts", import.meta.url), "utf8");
let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}
const deg = (r) => (r * 180 / Math.PI).toFixed(1);

// --- GLB structure (real file) ---
const glb = readFileSync(new URL("../client/src/assets/vivy.glb", import.meta.url));
const jsonLen = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8"));
let bin = null, off = 20 + jsonLen;
while (off < glb.length) {
  const len = glb.readUInt32LE(off), type = glb.subarray(off + 4, off + 8).toString();
  if (type === "BIN\0") bin = glb.subarray(off + 8, off + 8 + len);
  off += 8 + len;
}
const posAcc = gltf.accessors[gltf.meshes[0].primitives[0].attributes.POSITION];
const bv = gltf.bufferViews[posAcc.bufferView];
const start = (bv.byteOffset || 0) + (posAcc.byteOffset || 0);
console.log(`GLB bytes=${glb.length} skins=${(gltf.skins || []).length} animations=${(gltf.animations || []).length} meshes=${gltf.meshes.length} nodes=${gltf.nodes.length} vertices=${posAcc.count}`);
console.log(`GLB POSITION min=${posAcc.min} max=${posAcc.max}`);
check("GLB has no skin/clips (skeleton must be built)", !(gltf.skins || []).length && !(gltf.animations || []).length);
check("GLB vertex count", posAcc.count === 36972, `count=${posAcc.count}`);

// Model-local vertices: node rotation +90deg about X maps (x,y,z)->(x,-z,y)
const verts = [];
const bounds = { minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9, minZ: 1e9, maxZ: -1e9 };
for (let i = 0; i < posAcc.count; i++) {
  const x = bin.readFloatLE(start + i * 12);
  const y = -bin.readFloatLE(start + i * 12 + 8);
  const z = bin.readFloatLE(start + i * 12 + 4);
  verts.push([x, y, z]);
  bounds.minX = Math.min(bounds.minX, x); bounds.maxX = Math.max(bounds.maxX, x);
  bounds.minY = Math.min(bounds.minY, y); bounds.maxY = Math.max(bounds.maxY, y);
  bounds.minZ = Math.min(bounds.minZ, z); bounds.maxZ = Math.max(bounds.maxZ, z);
}
console.log(`model bounds x ${bounds.minX.toFixed(4)}..${bounds.maxX.toFixed(4)} y ${bounds.minY.toFixed(4)}..${bounds.maxY.toFixed(4)} z ${bounds.minZ.toFixed(4)}..${bounds.maxZ.toFixed(4)}`);

// --- Extract shipped pure functions ---
const b0 = src.indexOf("var VIVY_BONE_DEFS");
const b1 = src.indexOf("/* Convert Vivy's loaded mesh", b0);
if (b0 < 0 || b1 < 0) { console.error("FAIL extract skeleton block"); process.exit(1); }
const pure = new Function(src.slice(b0, b1)
  + "\nreturn {VIVY_BONE_DEFS, vivyJointPositions, vivySkinWeights, vivyPoseAngles};")();
const { VIVY_BONE_DEFS, vivyJointPositions, vivySkinWeights, vivyPoseAngles } = pure;

const expected = ["hips","spine","chest","neck","head",
  "shoulder_L","upperArm_L","foreArm_L","hand_L",
  "shoulder_R","upperArm_R","foreArm_R","hand_R",
  "thigh_L","shin_L","foot_L","thigh_R","shin_R","foot_R"];
check("19 bones with expected names",
  JSON.stringify(VIVY_BONE_DEFS.map(d => d.name)) === JSON.stringify(expected),
  `bones=${VIVY_BONE_DEFS.length}`);
check("every parent exists before child", VIVY_BONE_DEFS.every((d, i) =>
  d.parent === null || VIVY_BONE_DEFS.slice(0, i).some(p => p.name === d.parent)));

const joints = vivyJointPositions(bounds);
let jointsIn = true;
for (const d of VIVY_BONE_DEFS) {
  const j = joints[d.name];
  const inside = j.x >= bounds.minX && j.x <= bounds.maxX
    && j.y >= bounds.minY && j.y <= bounds.maxY
    && j.z >= bounds.minZ && j.z <= bounds.maxZ;
  if (!inside) jointsIn = false;
  console.log(`joint ${d.name} (${j.x.toFixed(3)}, ${j.y.toFixed(3)}, ${j.z.toFixed(3)})`);
}
check("all joints inside GLB bounds", jointsIn);
// Correct skeleton (Leo 套用 2026-12-31 對比圖): torso fractions
// hips .44/spine .50/chest .565/neck .605/head .645 of bounds H
// (head at skull base, not head centre .840), arms on the real
// near-horizontal T-pose axis, legs pelvis/knee/ankle.
{
  const H = bounds.maxY - bounds.minY, W = bounds.maxX - bounds.minX;
  const fy = n => (joints[n].y - bounds.minY) / H;
  const fx = n => Math.abs(joints[n].x - (bounds.minX + bounds.maxX) / 2) / W;
  const near = (v, t, tol = 0.01) => Math.abs(v - t) < tol;
  console.log(`torso fy hips=${fy("hips").toFixed(3)} spine=${fy("spine").toFixed(3)} chest=${fy("chest").toFixed(3)} neck=${fy("neck").toFixed(3)} head=${fy("head").toFixed(3)}`);
  console.log(`arm fx/fy shoulder=${fx("shoulder_R").toFixed(3)}/${fy("shoulder_R").toFixed(3)} upperArm=${fx("upperArm_R").toFixed(3)}/${fy("upperArm_R").toFixed(3)} foreArm=${fx("foreArm_R").toFixed(3)}/${fy("foreArm_R").toFixed(3)} hand=${fx("hand_R").toFixed(3)}/${fy("hand_R").toFixed(3)}`);
  console.log(`leg fx/fy thigh=${fx("thigh_R").toFixed(3)}/${fy("thigh_R").toFixed(3)} shin=${fx("shin_R").toFixed(3)}/${fy("shin_R").toFixed(3)} foot=${fx("foot_R").toFixed(3)}/${fy("foot_R").toFixed(3)}`);
  check("torso joints at corrected fractions (head skull base)",
    near(fy("hips"), .44) && near(fy("spine"), .50) && near(fy("chest"), .565)
    && near(fy("neck"), .605) && near(fy("head"), .645) && fy("head") < .70);
  check("arm joints on near-horizontal T-pose axis",
    near(fx("shoulder_R"), .07) && near(fx("upperArm_R"), .16)
    && near(fx("foreArm_R"), .34) && near(fx("hand_R"), .47)
    && fy("shoulder_R") > fy("upperArm_R") && fy("upperArm_R") > fy("foreArm_R")
    && fy("foreArm_R") - fy("hand_R") < .01 && fy("hand_R") > .48 && fy("hand_R") < .52);
  check("leg joints pelvis/knee/ankle",
    near(fx("thigh_R"), .085) && near(fy("thigh_R"), .435)
    && near(fx("shin_R"), .09) && near(fy("shin_R"), .185)
    && near(fx("foot_R"), .095) && near(fy("foot_R"), .075));
}

// --- Skin weights over every real vertex ---
let minSum = 1e9, maxSum = 0, maxInf = 0, totalInf = 0, badIndex = 0;
const dominant = {};
for (const [x, y, z] of verts) {
  const pairs = vivySkinWeights(x, y, z, joints, bounds);
  let sum = 0;
  for (const [idx, w] of pairs) {
    sum += w;
    if (idx < 0 || idx >= VIVY_BONE_DEFS.length || !(w > 0)) badIndex++;
  }
  minSum = Math.min(minSum, sum); maxSum = Math.max(maxSum, sum);
  maxInf = Math.max(maxInf, pairs.length); totalInf += pairs.length;
  const name = VIVY_BONE_DEFS[pairs[0][0]].name;
  dominant[name] = (dominant[name] || 0) + 1;
}
console.log(`weights vertices=${verts.length} sum ${minSum.toFixed(6)}..${maxSum.toFixed(6)} maxInfluences=${maxInf} avgInfluences=${(totalInf / verts.length).toFixed(3)}`);
console.log("dominant bone vertex counts " + JSON.stringify(dominant));
check("weight sums normalised", minSum > 0.999 && maxSum < 1.001);
check("at most 4 influences", maxInf <= 4 && maxInf >= 2);
check("no bad bone index/weight", badIndex === 0);
check("limb bones own real vertices",
  ["upperArm_L","upperArm_R","thigh_L","thigh_R","shin_L","shin_R","head"]
    .every(n => (dominant[n] || 0) > 100),
  ["upperArm_L","upperArm_R","thigh_L","thigh_R"].map(n => `${n}=${dominant[n]||0}`).join(" "));

// --- Pose angles (real numbers) ---
const walk = vivyPoseAngles({ moving: true, phase: Math.PI / 2, t: 0 });
console.log(`walk thigh_L=${deg(walk.angles.thigh_L[0])}deg thigh_R=${deg(walk.angles.thigh_R[0])}deg shin_L=${deg(walk.angles.shin_L[0])}deg shin_R=${deg(walk.angles.shin_R[0])}deg upperArm_L=${deg(walk.angles.upperArm_L[0])}deg upperArm_R=${deg(walk.angles.upperArm_R[0])}deg rootY=${walk.rootY.toFixed(3)}`);
check("walk thighs anti-phase", walk.angles.thigh_L[0] < -0.5 && walk.angles.thigh_R[0] > 0.5
  && Math.abs(walk.angles.thigh_L[0] + walk.angles.thigh_R[0]) < 1e-9);
// COO walk swing is +-16deg (0.28rad) around the hang; corrected
// bind is near-horizontal so upperArm x is the pure swing:
// L=+0.28 / R=-0.28 at phase pi/2.
check("walk arms anti-phase to legs (COO +-16deg swing)",
  Math.abs(walk.angles.upperArm_L[0] - 0.28) < 0.01
  && Math.abs(walk.angles.upperArm_R[0] + 0.28) < 0.01);
const walk2 = vivyPoseAngles({ moving: true, phase: Math.PI / 2 + 2.2, t: 0 });
check("walk knee bends during swing", Math.max(walk.angles.shin_L[0], walk.angles.shin_R[0],
  walk2.angles.shin_L[0], walk2.angles.shin_R[0]) > 0.55,
  `shin max=${deg(Math.max(walk.angles.shin_L[0], walk2.angles.shin_L[0]))}deg L`);

const sit = vivyPoseAngles({ sitting: true, atDesk: true, t: 0 });
const sofa = vivyPoseAngles({ sitting: true, atDesk: false, seatLift: 0.16, t: 0 });
console.log(`sit thigh=${deg(sit.angles.thigh_L[0])}deg shin=${deg(sit.angles.shin_L[0])}deg spine=${deg(sit.angles.spine[0])}deg upperArm=${deg(sit.angles.upperArm_L[0])}deg rootY=${sit.rootY.toFixed(2)} sofaRootY=${sofa.rootY.toFixed(2)}`);
check("sit thigh forward / shin down / spine lean",
  sit.angles.thigh_L[0] < -1.2 && sit.angles.shin_L[0] > 1.2 && sit.angles.spine[0] > 0.05);
check("sit root sinks, sofa seatLift kept",
  Math.abs(sit.rootY + 0.40) < 1e-9 && Math.abs(sofa.rootY + 0.24) < 1e-9);

const reach0 = vivyPoseAngles({ t: 0, doorReach: 0 });
const reachHalf = vivyPoseAngles({ t: 0, doorReach: 0.5 });
const reach1 = vivyPoseAngles({ t: 0, doorReach: 1 });
console.log(`door upperArm_R reach0=${deg(reach0.angles.upperArm_R[0])}deg reach0.5=${deg(reachHalf.angles.upperArm_R[0])}deg reach1=${deg(reach1.angles.upperArm_R[0])}deg foreArm_R=${deg(reach1.angles.foreArm_R[0])}deg shoulder_R=${deg(reach1.angles.shoulder_R[0])}deg`);
check("door right arm reaches forward with doorReach",
  reach1.angles.upperArm_R[0] < -0.7
  && reachHalf.angles.upperArm_R[0] < reach0.angles.upperArm_R[0]
  && reachHalf.angles.upperArm_R[0] > reach1.angles.upperArm_R[0]
  && reach1.angles.foreArm_R[0] < -0.3);

const wave = vivyPoseAngles({ waving: true, t: 0.3 });
check("wave raises right arm bone", wave.angles.upperArm_R[2] > 2.1,
  `upperArm_R rz=${deg(wave.angles.upperArm_R[2])}deg`);

// --- Anti-T-pose (2026-12-30 owner report): bind pose arms reach
// out (hands |x|~0.46), so idle/walk/sit must rotate arms INWARD
// (upperArm z: L positive, R negative) far from the horizontal
// bind pose, and the real arm vertices must be owned by arm bones.
const idle = vivyPoseAngles({ t: 0 });
console.log(`idle upperArm z L=${deg(idle.angles.upperArm_L[2])}deg R=${deg(idle.angles.upperArm_R[2])}deg foreArm z L=${deg(idle.angles.foreArm_L[2])}deg R=${deg(idle.angles.foreArm_R[2])}deg`);
// Corrected near-horizontal bind: hang is upperArm z 1.21 +
// foreArm z 0.63 (FK upper 15.9deg / fore 17.1deg out below).
check("idle arms hang like COO (shoulder neutral, z 1.21/0.63)",
  idle.angles.shoulder_L[2] === 0 && idle.angles.shoulder_R[2] === 0
  && idle.angles.upperArm_L[2] > 1.15 && idle.angles.upperArm_L[2] < 1.27
  && idle.angles.upperArm_R[2] < -1.15 && idle.angles.upperArm_R[2] > -1.27
  && idle.angles.foreArm_L[2] > 0.57 && idle.angles.foreArm_L[2] < 0.69
  && idle.angles.foreArm_R[2] < -0.57);
check("walk arms swing around the hang (z inward kept)",
  walk.angles.upperArm_L[2] > 1.15 && walk.angles.upperArm_R[2] < -1.15
  && walk.angles.foreArm_L[2] > 0.57 && walk.angles.foreArm_R[2] < -0.57);
const sofaPose = vivyPoseAngles({ sitting: true, atDesk: false, t: 0 });
console.log(`sit-desk upperArm z L=${deg(sit.angles.upperArm_L[2])}deg foreArm z L=${deg(sit.angles.foreArm_L[2])}deg sofa upperArm z L=${deg(sofaPose.angles.upperArm_L[2])}deg foreArm z L=${deg(sofaPose.angles.foreArm_L[2])}deg`);
check("sit arms inward/forward, not horizontal",
  sit.angles.upperArm_L[2] > 1.29 && sit.angles.upperArm_L[2] < 1.41
  && sit.angles.foreArm_L[1] > 1.7
  && sofaPose.angles.upperArm_L[2] > 1.01 && sofaPose.angles.upperArm_L[2] < 1.13
  && sofaPose.angles.foreArm_L[1] > 1.85);
const wavePose = vivyPoseAngles({ waving: true, t: 0.3 });
console.log(`wave upperArm_R z=${deg(wavePose.angles.upperArm_R[2])}deg foreArm_R z=${deg(wavePose.angles.foreArm_R[2])}deg left upperArm z=${deg(wavePose.angles.upperArm_L[2])}deg foreArm z=${deg(wavePose.angles.foreArm_L[2])}deg`);
check("wave right arm up, left arm still hangs",
  wavePose.angles.upperArm_R[2] > 2.1 && wavePose.angles.foreArm_R[2] < -0.1
  && wavePose.angles.upperArm_L[2] > 1.15
  && wavePose.angles.foreArm_L[2] > 0.57);
console.log(`door foreArm_R z reach1=${deg(reach1.angles.foreArm_R[2])}deg upperArm_R z reach1=${deg(reach1.angles.upperArm_R[2])}deg`);
check("door reach forearm forward, not out to the side",
  reach1.angles.foreArm_R[1] < -1.7 && reach1.angles.foreArm_R[2] < -0.8
  && reach1.angles.upperArm_R[2] < -0.8);
// Arm joints sit on the measured arm, hands far out in bind pose.
console.log(`joints hand_L=(${joints.hand_L.x.toFixed(3)},${joints.hand_L.y.toFixed(3)}) hand_R=(${joints.hand_R.x.toFixed(3)},${joints.hand_R.y.toFixed(3)}) foreArm_R=(${joints.foreArm_R.x.toFixed(3)},${joints.foreArm_R.y.toFixed(3)})`);
check("hand joints on measured bind-pose hands (|x|>0.40)",
  Math.abs(joints.hand_L.x) > 0.40 && Math.abs(joints.hand_R.x) > 0.40);
const armChain = (s) => (dominant["shoulder_" + s] || 0)
  + (dominant["upperArm_" + s] || 0) + (dominant["foreArm_" + s] || 0)
  + (dominant["hand_" + s] || 0);
check("arm chain owns the arm vertices",
  armChain("L") > 2000 && armChain("R") > 2000,
  `L=${armChain("L")} R=${armChain("R")}`);
// Far-out vertices are the visible bind-pose arms/hands: their
// dominant bone must be in the arm chain, not hips/chest/hair.
let farTotal = 0, farArm = 0;
for (const [x, y, z] of verts) {
  if (Math.abs(x) <= 0.32) continue;
  farTotal++;
  const name = VIVY_BONE_DEFS[vivySkinWeights(x, y, z, joints, bounds)[0][0]].name;
  if (/Arm|hand|shoulder/.test(name)) farArm++;
}
console.log(`far |x|>0.32 vertices=${farTotal} arm-dominant=${farArm} (${(farArm / farTotal * 100).toFixed(1)}%)`);
check("far arm/hand vertices arm-dominant >98%", farArm / farTotal > 0.98);
// Idle hand end position: rotate elbow+hand about the upperArm
// joint by upperArm z, then hand about the elbow by foreArm z.
function idleHand(side) {
  const ua = joints["upperArm_" + side], el = joints["foreArm_" + side],
    ha = joints["hand_" + side];
  const rz = (p, c, a) => ({
    x: c.x + (p.x - c.x) * Math.cos(a) - (p.y - c.y) * Math.sin(a),
    y: c.y + (p.x - c.x) * Math.sin(a) + (p.y - c.y) * Math.cos(a),
  });
  const el2 = rz(el, ua, idle.angles["upperArm_" + side][2]);
  const ha2 = rz(rz(ha, ua, idle.angles["upperArm_" + side][2]), el2,
    idle.angles["foreArm_" + side][2]);
  return ha2;
}
const handL = idleHand("L"), handR = idleHand("R");
console.log(`idle hand end L=(${handL.x.toFixed(3)},${handL.y.toFixed(3)}) R=(${handR.x.toFixed(3)},${handR.y.toFixed(3)}) bind |x|~0.43`);
check("idle hands end beside skirt (|x|<0.32, y<0.50)",
  Math.abs(handL.x) < 0.32 && Math.abs(handR.x) < 0.32
  && handL.y < 0.50 && handR.y < 0.50);
check("install snaps idle pose (no bind-pose first frames)",
  src.includes("snap=vivyPoseAngles({t:0"));

// --- FK joint positions per pose (2026-12-30 owner report: arms
// twisted standing, hands through armrests sitting). Full FK with
// three.js Euler XYZ (R = Rx*Ry*Rz) over the real joint positions.
// Model units; world x = 1.87 * model x, so an armchair armrest
// inner edge (0.24m) is model |x| 0.128 and lap hands must be
// inside it, forward of the torso and at lap height. ---
const Rx = a => [1,0,0, 0,Math.cos(a),-Math.sin(a), 0,Math.sin(a),Math.cos(a)];
const Ry = a => [Math.cos(a),0,Math.sin(a), 0,1,0, -Math.sin(a),0,Math.cos(a)];
const Rz = a => [Math.cos(a),-Math.sin(a),0, Math.sin(a),Math.cos(a),0, 0,0,1];
const mul3 = (A,B) => { const C = new Array(9);
  for (let r=0;r<3;r++) for (let c=0;c<3;c++)
    C[r*3+c] = A[r*3]*B[c] + A[r*3+1]*B[3+c] + A[r*3+2]*B[6+c];
  return C; };
const mv3 = (A,v) => [A[0]*v[0]+A[1]*v[1]+A[2]*v[2],
  A[3]*v[0]+A[4]*v[1]+A[5]*v[2], A[6]*v[0]+A[7]*v[1]+A[8]*v[2]];
function fkJoints(angles) {
  const world = {};
  for (const d of VIVY_BONE_DEFS) {
    const j = joints[d.name], e = angles[d.name] || [0,0,0];
    const Rl = mul3(Rx(e[0]), mul3(Ry(e[1]), Rz(e[2])));
    if (!d.parent) world[d.name] = { R: Rl, p: [j.x, j.y, j.z] };
    else {
      const pw = world[d.parent], pj = joints[d.parent];
      const off = mv3(pw.R, [j.x-pj.x, j.y-pj.y, j.z-pj.z]);
      world[d.name] = { R: mul3(pw.R, Rl),
        p: [pw.p[0]+off[0], pw.p[1]+off[1], pw.p[2]+off[2]] };
    }
  }
  return world;
}
const outDeg = (a,b) => Math.atan2(Math.abs(b[0]-a[0]), -(b[1]-a[1])) * 180/Math.PI;
for (const [label, pose] of [["idle", idle], ["walk", walk]]) {
  const w = fkJoints(pose.angles);
  for (const s of ["L","R"]) {
    const ua = w["upperArm_"+s].p, el = w["foreArm_"+s].p, ha = w["hand_"+s].p;
    console.log(`${label} ${s} elbow=(${el.map(v=>v.toFixed(3))}) hand=(${ha.map(v=>v.toFixed(3))}) upperOut=${outDeg(ua,el).toFixed(1)} foreOut=${outDeg(el,ha).toFixed(1)}`);
    // COO idle/walk segment directions: upper ~16deg out, fore
    // ~17deg out (walk peak 16.5/17.7 with swing) — Vivy FK must
    // land in that band, hand beside the skirt.
    check(`${label} ${s} arm hangs like COO (upper 13-18deg, fore 14-20deg out)`,
      outDeg(ua,el) > 13 && outDeg(ua,el) < 18
      && outDeg(el,ha) > 14 && outDeg(el,ha) < 20
      && Math.abs(ha[0]) > 0.12 && Math.abs(ha[0]) < 0.24 && ha[1] < 0.40);
  }
}
for (const [label, pose] of [["sitLap", sofaPose], ["sitDesk", sit]]) {
  const w = fkJoints(pose.angles);
  for (const s of ["L","R"]) {
    const el = w["foreArm_"+s].p, ha = w["hand_"+s].p;
    console.log(`${label} ${s} elbow=(${el.map(v=>v.toFixed(3))}) hand=(${ha.map(v=>v.toFixed(3))})`);
    check(`${label} ${s} hand in lap inside armrests (|x|<0.128, forward, lap height)`,
      Math.abs(ha[0]) < 0.128 && ha[2] > 0.14 && ha[1] > 0.38 && ha[1] < 0.52
      && Math.abs(el[0]) < 0.21);
  }
}
{
  const w = fkJoints(reach1.angles);
  const ha = w.hand_R.p;
  console.log(`door R hand=(${ha.map(v=>v.toFixed(3))})`);
  check("door R hand forward at handle height, not out to the side",
    ha[2] > 0.22 && Math.abs(ha[0]) < 0.22 && ha[1] > 0.50 && ha[1] < 0.62);
  const ww = fkJoints(wavePose.angles);
  console.log(`wave R hand=(${ww.hand_R.p.map(v=>v.toFixed(3))}) head joint y=${joints.head.y.toFixed(3)}`);
  check("wave R hand above head joint, L hand still hanging",
    ww.hand_R.p[1] > joints.head.y + 0.08 && ww.hand_L.p[1] < 0.40);
}

// --- Guardrails: real SkinnedMesh, chunked, no whole-model lean ---
check("scene builds THREE.Bone skeleton + SkinnedMesh",
  src.includes("new THREE.Bone()") && src.includes("new THREE.SkinnedMesh")
  && src.includes("new THREE.Skeleton(boneList)") && src.includes("skinIndex")
  && src.includes("skinWeight"));
check("weight computation chunked with yields",
  src.includes("CHUNK=6000") && src.includes("await yieldMainThread()"));
const u0 = src.indexOf("function updateVivyGlb");
const u1 = src.indexOf("\n}\n", u0);
const updateFn = src.slice(u0, u1);
check("updateVivyGlb poses bones, never leans holder",
  updateFn.includes("state.bones") && updateFn.includes("bone.quaternion.slerp")
  && !/holder\.rotation\.[xz]\s*[+\-]?=/.test(updateFn)
  && updateFn.includes("holder.rotation.set(0,0,0)"));
check("no no-rig badge / procedural claim left",
  !src.includes("no-rig") && !src.includes("procedural:true"));

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("ok Vivy 19-bone skeleton weights + walk/sit/door poses");
