// Deterministic check for the reduced-motion round: zone jumps
// (flyTo) and room jumps (flyToRoom) must land on exactly the same
// framing with the preference on, but instantly (no camAnim), and
// must still animate with it off. The CSS half pins the loader /
// HUD animation shutdown inside a prefers-reduced-motion block.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
const css = readFileSync(join(root, "client/src/office/office.css"), "utf8");

let failures = 0;
function ok(cond, label) {
  console.log(`${cond ? "ok" : "FAIL"} ${label}`);
  if (!cond) failures++;
}

function extract(name) {
  const start = scene.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`${name} not found in scene.ts`);
  let depth = 0, end = -1;
  for (let i = scene.indexOf("{", start); i < scene.length; i++) {
    if (scene[i] === "{") depth++;
    else if (scene[i] === "}" && --depth === 0) { end = i + 1; break; }
  }
  return scene.slice(start, end);
}

function makeWorld(reduced) {
  class V3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    clone() { return new V3(this.x, this.y, this.z); }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  }
  const camera = { position: new V3(0, 0, 0) };
  const controls = { target: new V3(0, 0, 0), updates: 0,
    update() { this.updates++; } };
  const active = [];
  const documentStub = {
    querySelectorAll: () => [{
      dataset: {},
      classList: { toggle: (cls, on) => active.push([cls, on]) },
    }],
  };
  const factory = new Function(
    "THREE", "camera", "controls", "document", "stopFollow",
    `var camAnim=null; var reduced=${reduced};
     var innerWidth=1280, innerHeight=800;
     var zones={all:{pos:[8,8,18],tgt:[0,0.8,-3.5]}};
     var bmItems=[{id:"r1",kind:"room",hidden:false,x:2,z:3,w:6,d:4}];
     ${extract("flyTo")}
     ${extract("flyToRoom")}
     return { flyTo, flyToRoom, camAnim: () => camAnim };`,
  );
  const world = factory({ Vector3: V3 }, camera, controls,
    documentStub, () => {});
  return { ...world, camera, controls, active };
}

// reduced: zone jump is instant, same panorama framing
{
  const w = makeWorld(true);
  w.flyTo("all");
  ok(w.camAnim() === null, "reduced flyTo creates no camAnim");
  ok(w.camera.position.x === 8 && w.camera.position.y === 8 &&
     w.camera.position.z === 18, "reduced flyTo lands on panorama position");
  ok(w.controls.target.x === 0 && w.controls.target.y === 0.8 &&
     w.controls.target.z === -3.5, "reduced flyTo lands on panorama target");
}
// not reduced: zone jump still animates to the same framing
{
  const w = makeWorld(false);
  w.flyTo("all");
  const a = w.camAnim();
  ok(!!a && a.toP.x === 8 && a.toP.z === 18 && a.toT.z === -3.5,
    "normal flyTo still animates to the same framing");
}
// reduced: room jump is instant, same computed framing
{
  const w = makeWorld(true);
  w.flyToRoom("r1");
  ok(w.camAnim() === null, "reduced flyToRoom creates no camAnim");
  // h = min(13, max(5, 1 + 6*0.5)) = 4 -> clamped to 5; dist = 2.4+1.8+4.5
  ok(w.camera.position.x === 2 && w.camera.position.y === 5 &&
     Math.abs(w.camera.position.z - (3 + 8.7)) < 1e-9,
    "reduced flyToRoom lands on the room framing");
  ok(w.controls.target.x === 2 && w.controls.target.y === 1 &&
     w.controls.target.z === 3, "reduced flyToRoom target is the room centre");
}
// not reduced: room jump still animates
{
  const w = makeWorld(false);
  w.flyToRoom("r1");
  const a = w.camAnim();
  ok(!!a && a.toT.x === 2 && a.toT.z === 3,
    "normal flyToRoom still animates");
}
// follow / preview flights honour the preference too
ok(scene.includes("if(reduced){ /* jump to the follow framing"),
  "flyToChar jumps instantly under reduced motion");
ok(scene.includes("if(instant||reduced){ /* on load / reduced motion"),
  "previewCeo jumps instantly under reduced motion");

// CSS: loader loops + HUD transitions off inside the media block
const tail = css.slice(css.lastIndexOf("Reduced-motion round"));
ok(tail.includes("@media (prefers-reduced-motion:reduce)"),
  "CSS round is gated on prefers-reduced-motion");
for (const sel of ["#loader .ldSun", "#loader .ldCloud",
    "#loader .ldSea::after", "#loader .ldCard", "#loader .ldLeaf",
    "#loader .ldDots i"])
  ok(tail.includes(sel), `loader animation off: ${sel}`);
ok(tail.includes("animation:none!important"),
  "loader animations are disabled, not slowed");
for (const sel of ["#bubble", ".emojiBubble", "#touchHint",
    "#liveStrip .bar i", ".bmCatCard"])
  ok(tail.includes(sel), `HUD transition off: ${sel}`);
ok(tail.includes("#loader .ldDots i{opacity:1;transform:none}"),
  "loader dots stay fully visible while static");

if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("all reduced-motion checks passed");
