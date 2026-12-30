// Deterministic check for the desktop mouse camera (Leo
// 2026-12-30): right/middle/Shift+left pan, left rotate only past
// a 6px threshold (short click picks chair/character), wheel
// zoom-to-cursor with distance/target clamps, no context menu, no
// page scroll, touch gestures untouched, panorama preset/reset
// preserved. Extracts the CAMERA-PURE helpers from scene.ts and
// runs them headless; source assertions pin the wiring.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ": " + detail : ""}`);
  if (!ok) failures++;
}
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

const start = src.indexOf("/* CAMERA-PURE-BEGIN */");
const end = src.indexOf("/* CAMERA-PURE-END */");
if (start < 0 || end < 0 || end <= start)
  throw new Error("CAMERA-PURE block not found in scene.ts");
const body = src.slice(start, end);
const cam = new Function(
  `${body}\nreturn { CAM_ROTATE_THRESHOLD_PX, CAM_TARGET_BOUNDS,
    camClampTarget, camGestureMode, camDragCrossed, camZoomStep,
    camRotateOffset };`,
)();

// Gesture mapping: pan buttons, rotate-pending, build left owned
// by build handlers.
check("right-drag pans", cam.camGestureMode(2, false, false) === "pan");
check("middle-drag pans", cam.camGestureMode(1, false, false) === "pan");
check("Shift+left pans", cam.camGestureMode(0, true, false) === "pan");
check("left rotate-pending (normal)",
  cam.camGestureMode(0, false, false) === "rotate-pending");
check("build left untouched by camera layer",
  cam.camGestureMode(0, false, true) === null);
check("build right still pans", cam.camGestureMode(2, false, true) === "pan");
check("build Shift+left pans", cam.camGestureMode(0, true, true) === "pan");

// Rotate threshold: short click never rotates.
check("threshold is 6px", cam.CAM_ROTATE_THRESHOLD_PX === 6);
check("3px move is still a click", !cam.camDragCrossed(3, 0));
check("6px move is still a click", !cam.camDragCrossed(6, 0));
check("7px move starts rotate", cam.camDragCrossed(7, 0));
check("diagonal past threshold rotates", cam.camDragCrossed(5, 5));

// Target clamp: camera cannot fly away.
{
  const c = cam.camClampTarget({ x: 999, y: 99, z: -999 });
  check("target clamped to bounds",
    c.x === 28 && c.y === 3 && c.z === -22, JSON.stringify(c));
}

// Zoom-to-cursor: anchor stays fixed relative to camera/target
// scaling; distance clamps to min/max (no wall clip / fly away).
{
  const tgt = { x: 0, y: 0.8, z: -3.5 };
  const camera = { x: 8, y: 8, z: 18 };
  const anchor = { x: 4, y: 0.8, z: 2 };
  const dist = Math.hypot(camera.x - tgt.x, camera.y - tgt.y,
    camera.z - tgt.z);
  const step = cam.camZoomStep(camera, tgt, anchor, dist / 2, 4.5, 80);
  check("zoom-in halves distance", near(step.distance, dist / 2, 1e-6),
    `${dist} -> ${step.distance}`);
  // Anchor invariance: (anchor-target) scales by the same ratio.
  const ratio = step.ratio;
  check("anchor scales with target (cursor point stays put)",
    near(step.target.x, anchor.x + (tgt.x - anchor.x) * ratio, 1e-9)
    && near(step.target.z, anchor.z + (tgt.z - anchor.z) * ratio, 1e-9));
  const minStep = cam.camZoomStep(camera, tgt, anchor, 0.01, 4.5, 80);
  check("zoom-in clamped at minDistance 4.5",
    near(minStep.distance, 4.5, 1e-6), `${minStep.distance}`);
  const maxStep = cam.camZoomStep(camera, tgt, anchor, 9999, 4.5, 80);
  check("zoom-out clamped at maxDistance 80",
    maxStep.distance <= 80 + 1e-6, `${maxStep.distance}`);
  check("camera never sinks below 0.5m", minStep.camera.y >= 0.5
    && maxStep.camera.y >= 0.5);
  const far = cam.camZoomStep(camera, tgt,
    { x: 500, y: 0.8, z: 500 }, dist * 2, 4.5, 80);
  check("zoom target clamped inside bounds",
    far.target.x <= 28 && far.target.z <= 22, JSON.stringify(far.target));
}

// Rotate offset: polar clamp + OrbitControls sign conventions.
{
  const off = { x: 8, y: 7.2, z: 21.5 };
  const r0 = Math.hypot(off.x, off.y, off.z);
  const right = cam.camRotateOffset(off, -0.2, 0, 0.12, Math.PI * 0.495);
  check("rotate keeps distance",
    near(Math.hypot(right.x, right.y, right.z), r0, 1e-9));
  check("drag right decreases theta (OrbitControls sign)",
    Math.atan2(right.x, right.z) < Math.atan2(off.x, off.z));
  // Handler passes dPhi = -2*pi*dy/h (OrbitControls): drag up
  // (dy<0, dPhi>0) lowers the camera toward maxPolar; drag down
  // raises it toward minPolar. Both clamp, never under floor.
  const lowered = cam.camRotateOffset(off, 0, 10, 0.12, Math.PI * 0.495);
  check("polar clamped at maxPolar (never under floor)",
    near(Math.acos(lowered.y / r0), Math.PI * 0.495, 1e-9)
    && lowered.y > 0);
  const raised = cam.camRotateOffset(off, 0, -10, 0.12, Math.PI * 0.495);
  check("polar clamped at minPolar",
    near(Math.acos(raised.y / r0), 0.12, 1e-9));
}

// Wiring assertions.
check("context menu prevented on canvas",
  /addEventListener\('contextmenu'[\s\S]{0,300}preventDefault/.test(src));
check("wheel handler non-passive + preventDefault (no page scroll)",
  src.includes("{capture:true,passive:false}")
  && /addEventListener\('wheel'[\s\S]{0,400}e\.preventDefault\(\)/.test(src));
check("mouse+pen layer (touch untouched)",
  src.includes("e.pointerType!=='mouse'&&e.pointerType!=='pen'"));
check("touch handled only by touchCamera",
  src.includes("controls.touches={ONE:null,TWO:null}") && src.includes("touch.start(e,") && src.includes("touch.move(e)"));
check("mouseButtons pan fallback mapping",
  src.includes("MIDDLE:THREE.MOUSE.PAN,RIGHT:THREE.MOUSE.PAN"));
check("panorama preset preserved (flyTo all southeast)",
  src.includes("camera.position.set(8,8,18)")
  && src.includes("flyTo('all',reduced)"));
check("short-click path seeded (downPos/downTime)",
  src.includes("downPos=[e.clientX,e.clientY];downTime=performance.now();"));
check("drag clears click (downPos=null on rotate start)",
  src.includes("downPos=null; /* a drag, not a click"));
check("build short right-click cancel preserved",
  src.includes("g.build&&g.button===2&&!g.moved"));
check("camera debug hook present",
  src.includes("window.__officeCameraDebug"));

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("desktop camera checks: all pass");
