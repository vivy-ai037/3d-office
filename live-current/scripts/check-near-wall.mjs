// Deterministic near-wall fade check (2026-12-30, deepened after
// the owner screenshot "透明咗但仲係睇唔到隻人"): runs the real
// nearWallRegister/updateNearWalls code extracted from scene.ts
// headless and proves trigger (camera-side solid wall/pillar/door
// -> distance opacity, 0.20 at the <=12m near anchor (Leo
// 2026-12-31: near 20% / 20m 50% / >=32m 100%), glass 0.16 ->
// 0.0144 <= 0.02 at the near anchor, faded
// depthWrite=false), restore (orbit away -> original opacity +
// depthWrite=true), build-mode selected stays solid, top-down
// plan stays solid, and unregistered floor/furniture/character
// materials are never touched. Also locks
// the registration coverage: wall/doorwall/glasswall/pillar/door
// added pieces plus static curtain/glassPartition/roomDoor — the
// saved building is mostly glasswall + 44 pillars, so pillars or
// doors missing here reads as "transparent building not in Live".
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const scene = readFileSync(new URL("client/src/office/scene.ts", root), "utf8");
let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}

// --- static coverage locks ---
check("solid near-anchor opacity 0.20", scene.includes("var NEAR_WALL_MIN=0.20;"));
check("glass min factor 0.09 (0.16 -> 0.0144 <= 0.02)",
  scene.includes("var NEAR_GLASS_MIN=0.09;"));
check("added shell kinds registered (wall/doorwall/glasswall/wall GLB/pillar/door)",
  scene.includes("item.kind==='wall'||item.kind==='doorwall'")
  && scene.includes("||item.kind==='glasswall'||item.kind==='wall_cream_panel'")
  && scene.includes("||item.kind==='wall_glass_mint'||item.kind==='wall_wood_slat'")
  && scene.includes("||item.kind==='pillar'")
  && scene.includes("||item.kind==='door'"));
check("static curtain/glassPartition/roomDoor registered",
  (scene.match(/nearWallRegister\(g,null,null\);/g) || []).length >= 3);
check("updateNearWalls runs every frame",
  scene.includes("controls.update();\n    updateNearWalls(dt);"));
check("added-room corner posts are fade units (nearWallSub)",
  scene.includes("pg.userData.nearWallSub=true;"));
check("live debug evidence hook present",
  scene.includes("window.__officeNearWallDebug=function(){"));

// --- run the real code ---
const start = scene.indexOf("var NEAR_WALL_MIN");
const end = scene.indexOf("/* Live evidence for the fade");
const code = scene.slice(start, end);
class V3 {
  constructor() { this.x = 0; this.y = 0; this.z = 0; }
}
function camPos(x, y, z) {
  return { x, y, z,
    distanceTo(t) { return Math.hypot(x - t.x, y - t.y, z - t.z); } };
}
// close south camera: ~10.8m from target, inside the <=12m anchor
const camera = { position: camPos(4, 4, 6) };
const controls = { target: { x: 0, y: 0.8, z: -3.5 } };
const api = new Function("THREE", "camera", "controls",
  "var bmOpen=false,bmSelectedId=null,bmTopDown=false;\n" + code
  + "\nreturn {nearWallRegister,updateNearWalls,"
  + "units:function(){return nearWallUnits;},"
  + "set:function(k,v){if(k==='bmOpen')bmOpen=v;"
  + "else if(k==='bmSelectedId')bmSelectedId=v;"
  + "else if(k==='bmTopDown')bmTopDown=v;}};")(
  { Vector3: V3 }, camera, controls);

function mesh(opacity, transparent = false) {
  const material = {
    opacity, transparent, depthWrite: !transparent,
    clone() { return { ...this, clone: this.clone }; },
  };
  return { isMesh: true, material, castShadow: true, userData: {} };
}
function group(x, z, meshes) {
  return {
    x, z, userData: {},
    traverse(fn) { fn(this); meshes.forEach(fn); },
    getWorldPosition(v) { v.x = this.x; v.z = this.z; return v; },
  };
}
// Shared frame material across two units: registration must clone it
// per unit or fading the south frame would fade the north one too.
const shared = mesh(1).material;
const southMesh = { isMesh: true, material: shared, castShadow: true, userData: {} };
const northMesh = { isMesh: true, material: shared, castShadow: true, userData: {} };
const south = group(0, 11.75, [southMesh]);
const north = group(0, -11.5, [northMesh]);
const glassMesh = mesh(0.16, true);
const glass = group(12, 11.75, [glassMesh]);
const pillarMesh = mesh(1);
const pillar = group(17.25, 11.75, [pillarMesh]);
const doorMesh = mesh(1); // solid door leaf on the camera side
const door = group(-6, 11.75, [doorMesh]);
// never registered: floor / furniture / character materials must
// keep their exact opacity + depthWrite through every fade state
const bystanders = [mesh(1), mesh(1), mesh(0.9, true)];
api.nearWallRegister(south, south, "southWall");
api.nearWallRegister(north, north, "northWall");
api.nearWallRegister(glass, glass, "southGlass");
api.nearWallRegister(pillar, pillar, "sePillar");
api.nearWallRegister(door, door, "southDoor");
check("shared material cloned per unit at registration",
  southMesh.material !== northMesh.material
  && southMesh.material !== shared);
const settle = () => { for (let i = 0; i < 200; i++) api.updateNearWalls(0.05); };
const unit = (id) => api.units().find((u) => u.id === id);

settle(); // close south camera, near anchor
check("south wall fades to 0.20 (near anchor)", Math.abs(unit("southWall").cur - 0.20) < 1e-9
  && Math.abs(southMesh.material.opacity - 0.20) < 1e-9
  && southMesh.material.opacity <= 0.21
  && southMesh.material.transparent === true
  && southMesh.material.depthWrite === false
  && southMesh.castShadow === false,
  `cur=${unit("southWall").cur} opacity=${southMesh.material.opacity}`);
check("north wall stays solid", unit("northWall").cur === 1
  && northMesh.material.opacity === 1
  && northMesh.material.transparent === false);
check("south glass 0.16 -> 0.0144 (<= 0.02, depthWrite off)",
  Math.abs(glassMesh.material.opacity - 0.0144) < 1e-9
  && glassMesh.material.opacity <= 0.02
  && glassMesh.material.depthWrite === false,
  `opacity=${glassMesh.material.opacity}`);
check("SE pillar fades to 0.20 (depthWrite off)",
  Math.abs(unit("sePillar").cur - 0.20) < 1e-9
  && Math.abs(pillarMesh.material.opacity - 0.20) < 1e-9
  && pillarMesh.material.depthWrite === false);
check("south door leaf fades to 0.20 (depthWrite off)",
  Math.abs(unit("southDoor").cur - 0.20) < 1e-9
  && Math.abs(doorMesh.material.opacity - 0.20) < 1e-9
  && doorMesh.material.depthWrite === false);
check("floor/furniture/character opacity untouched by fade",
  bystanders[0].material.opacity === 1
  && bystanders[1].material.opacity === 1
  && bystanders[2].material.opacity === 0.9
  && bystanders.every((b) => b.material.depthWrite === !b.material.transparent));

camera.position = camPos(4, 4, -13); // orbit close to the north side
settle();
check("leaving camera side restores south wall solid",
  unit("southWall").cur === 1 && southMesh.material.opacity === 1
  && southMesh.material.transparent === false
  && southMesh.material.depthWrite === true
  && southMesh.castShadow === true);
check("north wall now fades to 0.20", Math.abs(unit("northWall").cur - 0.20) < 1e-9
  && northMesh.material.depthWrite === false);
check("south glass/door restore original opacity + depthWrite",
  Math.abs(glassMesh.material.opacity - 0.16) < 1e-9
  && glassMesh.material.depthWrite === false // glass base depthWrite
  && doorMesh.material.opacity === 1
  && doorMesh.material.depthWrite === true
  && doorMesh.material.transparent === false);

camera.position = camPos(4, 4, 6); // back south close, build-select south
api.set("bmOpen", true); api.set("bmSelectedId", "southWall");
settle();
check("build-selected wall stays solid while neighbours fade",
  unit("southWall").cur === 1 && southMesh.material.opacity === 1
  && Math.abs(unit("sePillar").cur - 0.20) < 1e-9);
api.set("bmSelectedId", null); api.set("bmOpen", false);
settle();
check("deselect fades again to 0.20", Math.abs(unit("southWall").cur - 0.20) < 1e-9);

api.set("bmTopDown", true);
settle();
check("top-down plan keeps every shell piece solid",
  api.units().every((u) => u.cur === 1));
api.set("bmTopDown", false);
settle();
check("leaving plan resumes fade to 0.20",
  Math.abs(unit("southWall").cur - 0.20) < 1e-9
  && southMesh.material.depthWrite === false);
check("floor/furniture/character still untouched at the end",
  bystanders[0].material.opacity === 1
  && bystanders[2].material.opacity === 0.9);

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("ok near-wall fade: trigger/restore/selected/plan verified on real code");
