// Deterministic check for pointer routing + character follow
// (Leo 2026-12-31: drag must rotate in normal AND build mode;
// avatar click must FOLLOW, tap again / drag cancels).
// Runs the real pointerRoute/touchCamera from camera.js and the
// real dockFocus/stopFollow/flyToChar extracted from scene.ts.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pointerRoute, touchCamera } from "../client/src/office/camera.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
let failures = 0;
function ok(cond, label) {
  console.log(`${cond ? "ok" : "FAIL"} ${label}`);
  if (!cond) failures++;
}

// --- pointer routing matrix ---
const floor = { item: { id: "f1", kind: "floor_oak" }, handle: null };
const room = { item: { id: "r1", kind: "room" }, handle: null };
const desk = { item: { id: "d1", kind: "desk" }, handle: null };
const handle = { item: { id: "d1", kind: "desk" }, handle: "se" };
const route = (o) => pointerRoute({
  build: false, ghost: false, ghostHit: false, pick: null,
  selected: null, alt: false, button: 0, shift: false,
  pointerType: "mouse", ...o,
});
ok(route({}) === "rotate-pending", "normal mouse drag rotates");
ok(route({ pointerType: "touch" }) === "rotate", "normal touch drag orbits");
ok(route({ build: true }) === "rotate-pending", "build empty-ground drag rotates");
ok(route({ build: true, pick: floor, selected: "f1" }) === "rotate-pending",
  "build selected-floor drag rotates (not piece move)");
ok(route({ build: true, pick: room, selected: "r1" }) === "rotate-pending",
  "build selected room-plate drag rotates");
ok(route({ build: true, pick: desk, selected: null }) === "rotate-pending",
  "build unselected furniture drag rotates (short click selects)");
ok(route({ build: true, pick: desk, selected: "d1" }) === "piece",
  "build selected furniture drag moves the piece");
ok(route({ build: true, pick: handle, selected: "d1" }) === "piece",
  "resize handle drag edits");
ok(route({ build: true, pick: floor, selected: "f1", alt: true }) === "piece",
  "Alt+drag moves a selected floor deliberately");
ok(route({ build: true, pointerType: "touch", pick: floor, selected: "f1" }) === "rotate",
  "build touch floor drag orbits");
ok(route({ build: true, ghost: true }) === "ghost-pending",
  "desktop ghost drag rotates, short click confirms");
ok(route({ button: 2 }) === "pan" && route({ button: 0, shift: true }) === "pan",
  "right/Shift+left drag pans");

// --- touch orbit actually rotates the camera ---
{
  class V3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
    setFromSpherical(s) {
      this.x = s.radius * Math.sin(s.phi) * Math.sin(s.theta);
      this.y = s.radius * Math.cos(s.phi);
      this.z = s.radius * Math.sin(s.phi) * Math.cos(s.theta);
      return this;
    }
    setFromMatrixColumn() { return this; }
    crossVectors() { return this; }
    length() { return Math.hypot(this.x, this.y, this.z); }
    setLength(n) { const l = this.length() || 1; this.x *= n / l; this.y *= n / l; this.z *= n / l; return this; }
  }
  class Spherical {
    setFromVector3(v) {
      this.radius = v.length();
      this.phi = Math.acos(v.y / this.radius);
      this.theta = Math.atan2(v.x, v.z);
      return this;
    }
  }
  const T = { Vector3: V3, Spherical, MathUtils: { clamp: (v, a, b) => Math.max(a, Math.min(b, v)) } };
  const camera = { position: new V3(8, 8, 18), fov: 46, up: new V3(0, 1, 0), matrix: {} };
  const controls = {
    target: new V3(0, 0.8, -3.5), rotateSpeed: 0.62,
    minPolarAngle: 0.12, maxPolarAngle: Math.PI * 0.495,
    minDistance: 4.5, maxDistance: 80,
  };
  const canvas = { setPointerCapture() {}, clientHeight: 800 };
  let interrupts = 0;
  const touch = touchCamera(T, canvas, camera, controls, () => { interrupts++; });
  const theta0 = Math.atan2(camera.position.x - controls.target.x,
    camera.position.z - controls.target.z);
  touch.start({ pointerType: "touch", pointerId: 1, clientX: 200, clientY: 400 }, false, false);
  for (let i = 1; i <= 10; i++) {
    touch.move({ pointerId: 1, clientX: 200 + i * 20, clientY: 400, timeStamp: i * 16 });
  }
  const theta1 = Math.atan2(camera.position.x - controls.target.x,
    camera.position.z - controls.target.z);
  ok(Math.abs(theta1 - theta0) > 0.1,
    `touch drag rotates camera (theta ${theta0.toFixed(3)} -> ${theta1.toFixed(3)})`);
  ok(interrupts >= 1, "touch orbit interrupts follow/fly (drag cancels follow)");
  touch.end({ pointerId: 1 });
  // stuck-hold self-heal wiring in scene.ts
  ok(scene.includes("if(touch.mode==='hold')touch.reset();"),
    "stuck touch hold self-heals on next press");
  ok(scene.includes("bmDrag.pointerId===e.pointerId"),
    "touch onPiece only for the pointer owning the drag");
}

// --- follow state machine: real dockFocus/stopFollow/flyToChar ---
function extract(name) {
  const start = scene.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`${name} not found`);
  let depth = 0, end = -1;
  for (let i = scene.indexOf("{", start); i < scene.length; i++) {
    if (scene[i] === "{") depth++;
    else if (scene[i] === "}" && --depth === 0) { end = i + 1; break; }
  }
  return scene.slice(start, end);
}
{
  const pos = { ceo: { x: 1, z: 2 }, coo: { x: -3, z: 4 }, vivy: { x: 5, z: -6 } };
  const toasts = [];
  let now = 0;
  class V3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    clone() { return new V3(this.x, this.y, this.z); }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  }
  const factory = new Function(
    "THREE", "charGroup", "charName", "renderFollow", "endPreview",
    "showEmoji", "bmToast", "camera", "controls", "panel", "performance",
    `var followWho=null, camAnim=null, reduced=false;
     var followPrev=new THREE.Vector3();
     var dockFocusAt={};
     ${extract("stopFollow")}
     ${extract("flyToChar")}
     ${extract("dockFocus")}
     return { dockFocus, stopFollow, get followWho(){return followWho;},
       get camAnim(){return camAnim;} };`,
  );
  const w = factory(
    { Vector3: V3 },
    (who) => ({ position: pos[who] }),
    (who) => (who === "vivy" ? "Vivy" : who.toUpperCase()),
    () => {}, () => {}, () => {},
    (m) => toasts.push(m),
    { position: new V3(0, 0, 0) },
    { target: new V3(0, 0, 0), update() {} },
    { classList: { remove() {} } },
    { now: () => now },
  );
  now = 1000; w.dockFocus("vivy");
  ok(w.followWho === "vivy", "avatar tap starts following Vivy");
  ok(w.camAnim && w.camAnim.follow === "vivy",
    "follow fly-in tracks the character (camAnim.follow)");
  ok(toasts.some((t) => t.includes("跟隨緊 Vivy")),
    "toast announces follow + how to cancel");
  now = 1100; w.dockFocus("vivy"); // synthetic click after tap
  ok(w.followWho === "vivy", "dedupe: click after tap does not toggle off");
  now = 3000; w.dockFocus("vivy"); // deliberate second tap
  ok(w.followWho === null, "second tap on same avatar cancels follow");
  now = 5000; w.dockFocus("ceo");
  ok(w.followWho === "ceo", "tap CEO follows CEO");
  now = 7000; w.dockFocus("coo");
  ok(w.followWho === "coo", "tap another avatar switches follow");
  w.stopFollow(); // what every camera drag layer calls
  ok(w.followWho === null, "camera drag (stopFollow) cancels follow");
  ok(scene.includes("g.mode='rotate';g.moved=true;camAnim=null;stopFollow();"),
    "mouse rotate drag cancels follow");
  ok(scene.includes("camAnim=null;stopFollow();"),
    "pan/wheel cancels follow");
  ok(scene.includes("camAnim.toP.set(fp0.x+3.1,5.6,fp0.z+7.6);"),
    "follow fly-in destination matches follow framing (no flip)");
}

if (failures) {
  console.error(`\n${failures} check(s) FAILED`);
  process.exit(1);
}
console.log("\nall pointer-follow checks passed");
