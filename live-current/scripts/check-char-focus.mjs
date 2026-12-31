// Deterministic check for character focus (dock avatar / name label /
// health-bar tap -> one-shot camera fly, no follow lock):
// runs the real focusChar from scene.ts against stubs and verifies
// snapshot targeting, reduced-motion instant jump, build-mode guard,
// toast wording, plus the static HUD contract (aria/title naming who
// is focused, >=44px dock targets, safe-area, hover-only styling,
// focus-visible, build mode hiding the dock, quota-bar hit expansion,
// reset view still returning to the panorama via flyTo('all')).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
const css = readFileSync(join(root, "client/src/office/office.css"), "utf8");
const markup = readFileSync(join(root, "client/src/office/markup.ts"), "utf8");
const responsive = readFileSync(join(root, "client/src/office/responsive.css"), "utf8");

let failures = 0;
function ok(cond, label) {
  console.log(`${cond ? "ok" : "FAIL"} ${label}`);
  if (!cond) failures++;
}

// --- run the real focusChar with stubs ---
const start = scene.indexOf("function focusChar(who){");
if (start < 0) throw new Error("focusChar not found in scene.ts");
let depth = 0, end = -1;
for (let i = scene.indexOf("{", start); i < scene.length; i++) {
  if (scene[i] === "{") depth++;
  else if (scene[i] === "}" && --depth === 0) { end = i + 1; break; }
}
const focusSrc = scene.slice(start, end);

function makeWorld({ reduced = false, bmOpen = false } = {}) {
  const pos = { ceo: { x: 1, z: 2 }, coo: { x: -3, z: 4 }, vivy: { x: 5, z: -6 } };
  const calls = { stopFollow: 0, endPreview: 0, toast: [], controlsUpdate: 0 };
  class V3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    clone() { return new V3(this.x, this.y, this.z); }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  }
  const camera = { position: new V3(0, 0, 0) };
  const controls = { target: new V3(0, 0, 0), update() { calls.controlsUpdate++; } };
  const factory = new Function(
    "THREE", "charGroup", "charName", "stopFollow", "endPreview",
    "bmToast", "camera", "controls",
    `var camAnim=null; var bmOpen=${bmOpen}; var reduced=${reduced};
     ${focusSrc}
     return { focusChar, camAnim: () => camAnim };`,
  );
  const world = factory(
    { Vector3: V3 },
    (who) => ({ position: pos[who] }),
    (who) => (who === "ceo" ? "高速ババア" : who === "vivy" ? "Vivy" : "Leo 嘅 Muse"),
    () => { calls.stopFollow++; },
    () => { calls.endPreview++; },
    (msg) => { calls.toast.push(msg); },
    camera, controls,
  );
  return { ...world, pos, calls, camera, controls };
}

// smooth fly: destination is the tap-moment snapshot, no follow field
{
  const w = makeWorld();
  w.focusChar("coo");
  const anim = w.camAnim();
  ok(anim && anim.toT.x === -3 && anim.toT.z === 4 && anim.toT.y === 1.1,
    "focus target = character position at tap moment");
  ok(Math.abs(anim.toP.x - 0.1) < 1e-9 && anim.toP.y === 5.6 && Math.abs(anim.toP.z - 11.6) < 1e-9,
    "focus camera offset matches flyToChar framing (south side)");
  ok(!("follow" in anim), "camAnim carries no follow field (no lock)");
  w.pos.coo.x = 99; w.pos.coo.z = 99; // character walks off mid-flight
  ok(anim.toT.x === -3 && anim.toT.z === 4,
    "destination stays at snapshot while character moves");
  ok(w.calls.stopFollow === 1 && w.calls.endPreview === 1,
    "existing follow lock / CEO preview released first");
  ok(w.calls.toast.length === 1 && w.calls.toast[0] === "已聚焦 Leo 嘅 Muse",
    "toast announces who was focused");
}
// CEO from the dock focuses too (no preview hold, no wave/emoji in focusChar)
{
  const w = makeWorld();
  w.focusChar("ceo");
  ok(w.camAnim() && w.camAnim().toT.x === 1 && w.calls.toast[0] === "已聚焦 高速ババア",
    "CEO dock tap focuses CEO");
  ok(!/previewCeo|showEmoji|waveUntil|followWho\s*=/.test(focusSrc),
    "focusChar triggers no preview/wave/emoji/follow assignment");
}
// reduced motion: instant jump, no camAnim
{
  const w = makeWorld({ reduced: true });
  w.focusChar("vivy");
  ok(w.camAnim() === null, "reduced motion: no camera animation");
  ok(Math.abs(w.camera.position.x - 8.1) < 1e-9 && w.camera.position.y === 5.6
    && Math.abs(w.camera.position.z - 1.6) < 1e-9
    && w.controls.target.x === 5 && w.controls.target.z === -6,
    "reduced motion: camera jumps straight to the framing");
  ok(w.calls.controlsUpdate === 1, "reduced motion: controls updated once");
}
// build mode: focus is a no-op (never steals build clicks)
{
  const w = makeWorld({ bmOpen: true });
  w.focusChar("ceo");
  ok(w.camAnim() === null && w.calls.toast.length === 0
    && w.calls.stopFollow === 0,
    "build mode: focusChar does nothing");
}

// --- wiring: dock + health bar both route to focusChar ---
ok(scene.includes("dockFocus(b.dataset.char)")&&scene.includes("focusChar(who)"),
  "dock avatar/label click calls focusChar");
ok(!scene.includes("previewCeo(true)"),
  "dock no longer preview-holds CEO");
ok(scene.includes("if(quotaWho){focusChar(quotaWho);return;}"),
  "health-bar tap calls focusChar before the model raycast");
ok(scene.includes("Math.max((q.right-q.left)/2,22)")
  && scene.includes("Math.max((q.bottom-q.top)/2,22)"),
  "health-bar hit rect expanded to at least 44x44px");
const pointerUp = scene.slice(scene.indexOf("renderer.domElement.addEventListener('pointerup'"));
ok(pointerUp.startsWith("renderer.domElement.addEventListener('pointerup',function(e){\n  if(bmOpen||!downPos)return;"),
  "canvas taps (incl. health bar) ignored in build mode");
ok(scene.includes("body.building #charDock") || css.includes("body.building #charDock{display:none!important}"),
  "dock hidden in build mode (CSS)");
ok(scene.includes("flyTo('all',reduced)"),
  "reset view still returns to panorama (flyTo('all'), reduced-aware)");

// --- aria / title name the focus target, in markup and at runtime ---
for (const label of ["聚焦高速ババア（CEO）", "聚焦 Leo 嘅 Muse（COO）", "聚焦 Vivy（CCO）"]) {
  ok(markup.includes(`aria-label=\\"${label}\\" title=\\"${label}\\"`),
    `markup aria-label+title: ${label}`);
}
ok(scene.includes("b.setAttribute('aria-label',label)")
  && scene.includes("b.setAttribute('title',label)"),
  "scene sets dock aria-label + title to the focus label");
// native <button> = Enter/Space for free; no global key handler added
ok((markup.match(/<button type=\\"button\\" data-char=/g) || []).length === 3,
  "three native dock buttons (keyboard Enter/Space, typing untouched)");

// --- toast is the existing aria-live system, not a second one ---
ok(scene.includes("bmToastEl.setAttribute('aria-live','polite')")
  && scene.includes("bmToast('已聚焦 '+charName(who))"),
  "focus feedback reuses bmToast aria-live toast");
ok((scene.match(/id='bmToast'|id=\"bmToast\"/g) || []).length === 1,
  "exactly one toast element in the scene");

// --- CSS contract: sizes, safe-area, hover, focus, reduced motion ---
ok(/#charDock button\{[^}]*width:58px;height:58px/.test(css),
  "desktop dock button 58px");
ok(/#charDock button\{width:46px;height:46px;min-height:46px/.test(css),
  "phone dock button 46px (>=44)");
ok(/#charDock button\{width:52px;height:52px;min-height:52px\}/.test(css),
  "coarse-pointer dock button 52px");
ok(css.includes("#charDock{right:calc(14px + env(safe-area-inset-right,0px))}"),
  "dock right safe-area");
ok(css.includes("top:calc(66px + env(safe-area-inset-top,0px))"),
  "phone dock top safe-area");
ok(css.includes("#charDock .charItem b{pointer-events:auto"),
  "name label is part of the tap target");
ok(css.includes("#charDock button:focus-visible{outline:3px solid #2f6b8f"),
  "dock focus-visible ring");
ok(css.includes("@media (hover:hover) and (pointer:fine)")
  && css.includes("#charDock .charItem b:hover"),
  "label hover only on hover-capable devices");
ok(css.includes("@media (hover:none)")
  && css.includes("#charDock button:hover{background:rgba(255,251,240,.96)}"),
  "no tap-hover residue on touch");
ok(/@media \(prefers-reduced-motion:reduce\)\{\s*#charDock button\{transition:none\}/.test(css),
  "reduced motion: dock transition off");
ok(css.includes("body:not(.building) #bmToast{")
  && css.includes("bottom:calc(96px + max(env(safe-area-inset-bottom,0px),var(--bottom-padding,0px)))"),
  "focus toast clears bottom zone bar + safe area");

// --- dock tap robustness (2026-12-31 Leo: Vivy icon click dead) ---
// pointer tap beside click, drag threshold, click suppression,
// dock stacked above the top bar so no overlay eats the tap.
ok(scene.includes("document.addEventListener('pointerdown'")&&scene.includes("document.addEventListener('pointerup'")&&scene.includes("dockItemOf(e)"),
  "dock avatar/label has capture-phase pointer tap handler beside click");
ok(scene.includes("dx*dx+dy*dy>100||!quick"),
  "dock drag (>10px or >600ms) never focuses");
ok(scene.includes("now-dockFocusAt[who]<700"),
  "click after handled tap deduped (focus exactly once)");
ok(responsive.includes("#zoomCtl{left:var(--edge);right:auto;bottom:auto;pointer-events:none}"),
  "zoom controls cannot stretch over the dock (root cause: right+bottom re-added)");
ok(responsive.includes("#charDock{z-index:40}"),
  "dock z-index above top bar (19) and panel (24); hidden in build mode");
ok(responsive.includes("#charDock .charItem{pointer-events:auto"),
  "whole charItem (avatar + name) receives pointer events");
for(const who of ["ceo","coo","vivy"]){
  ok(markup.includes(`data-char=\\"${who}\\"`),`dock item present: ${who}`);
}

console.log(failures ? `\n${failures} FAILURES` : "\nall checks passed");
process.exit(failures ? 1 : 0);
