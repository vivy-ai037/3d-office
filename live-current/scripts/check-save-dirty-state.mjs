// Deterministic check for the unsaved-changes indicator round:
// the real bmMarkDirty / bmUpdateSaveLine / bmSyncSaveBtn /
// bmSetSaveState / bmSave functions from scene.ts run against
// stubs, covering dirty set, saving (disabled + aria-busy +
// re-entry guard), success (dirty cleared, brief saved state,
// delayed exit, edit cancels exit), failure (dirty retained,
// button re-enabled), and the aria-live mirror. CSS half pins
// the dot at every size, the phone icon glyphs, reduced-motion
// static dot, and hover gating.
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

function makeWorld(saveImpl) {
  const btn = {
    dataset: {}, disabled: false, textContent: "套用場景", title: "",
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = v; },
  };
  const live = { textContent: "" };
  const saveLine = { textContent: "" };
  const bodyClasses = new Set();
  const toasts = [], opens = [];
  const timers = new Map();
  let timerSeq = 0;
  const fakeSetTimeout = (fn, ms) => {
    const id = ++timerSeq;
    timers.set(id, { fn, ms });
    return id;
  };
  const fakeClearTimeout = (id) => timers.delete(id);
  const runTimers = (ms) => {
    for (const [id, t] of [...timers]) {
      if (t.ms === ms) { timers.delete(id); t.fn(); }
    }
  };
  const factory = new Function(
    "bmHud", "document", "window", "bmToast", "bmSetOpen", "bmClone",
    "officeScenesSync", "pad2", "setTimeout", "clearTimeout",
    `var bmItems=[{id:"a",kind:"desk"}];
     var bmDirty=false, bmSavedSnapshot=JSON.stringify(bmItems);
     var bmSavedAt=null, bmSaveLineEl=null;
     var bmSaveState='idle',bmSaveStateT=0,bmSaveCloseT=0;
     var bmServerItemIds={a:true};
     ${extract("bmSavePayload")}
     ${extract("bmSyncSaveBtn")}
     ${extract("bmSetSaveState")}
     ${extract("bmMarkDirty")}
     ${extract("bmUpdateSaveLine")}
     ${extract("bmSave")}
     return { bmMarkDirty, bmUpdateSaveLine, bmSave,
       editItem: () => { bmItems.push({id:"b",kind:"chair"});
         bmMarkDirty(); },
       get dirty() { return bmDirty; },
       get state() { return bmSaveState; } };`,
  );
  const world = factory(
    { querySelector: (s) =>
        s === "#bmSave" ? btn : s === "#bmSaveLive" ? live : null },
    { body: { classList: {
        toggle: (cls, on) => on ? bodyClasses.add(cls)
                                 : bodyClasses.delete(cls) } } },
    { __officeLayoutSave: saveImpl },
    (m) => toasts.push(m),
    (open) => opens.push(open),
    (x) => JSON.parse(JSON.stringify(x)),
    () => {},
    (n) => String(n).padStart(2, "0"),
    fakeSetTimeout, fakeClearTimeout,
  );
  // attach stubs without spreading: world.dirty/state are getters
  return Object.assign(world, { btn, live, saveLine, bodyClasses,
    toasts, opens, runTimers });
}

// --- dirty set: dot class, button label, live announcement once ---
{
  const w = makeWorld(() => Promise.resolve(null));
  w.bmUpdateSaveLine();
  ok(!w.bodyClasses.has("bm-dirty"), "clean: no bm-dirty body class");
  ok(w.btn.attrs["aria-label"] === "套用場景", "clean: plain save label");
  w.bmMarkDirty();
  ok(w.dirty === true, "edit marks dirty");
  ok(w.bodyClasses.has("bm-dirty"), "dirty: bm-dirty drives the dot");
  ok(w.btn.attrs["aria-label"] === "套用場景（有未儲存變更）",
    "dirty: aria-label says 有未儲存變更");
  ok(w.btn.title === "套用場景（有未儲存變更）",
    "dirty: title says 有未儲存變更");
  ok(w.live.textContent === "未儲存", "dirty: aria-live announces 未儲存");
  const before = w.live.textContent;
  w.bmMarkDirty();
  ok(w.live.textContent === before,
    "repeat edits do not re-announce the same text");
}

// --- saving -> success: disabled, aria-busy, saved flash, exit ---
{
  let resolveSave, saveCalls = 0;
  const w = makeWorld(() => {
    saveCalls++;
    return new Promise((r) => { resolveSave = r; });
  });
  w.bmMarkDirty();
  const p = w.bmSave(true);
  ok(w.btn.disabled === true, "saving: button disabled");
  ok(w.btn.dataset.state === "saving", "saving: data-state=saving");
  ok(w.btn.attrs["aria-busy"] === "true", "saving: aria-busy=true");
  ok(w.btn.textContent === "儲存緊…", "saving: button shows 儲存緊…");
  ok(w.live.textContent === "儲存緊…", "saving: aria-live announces");
  const again = await w.bmSave(true);
  ok(again === false && saveCalls === 1,
    "saving: re-entry (Enter key) cannot double-save");
  resolveSave(null);
  ok(await p === true, "success: bmSave resolves true");
  ok(w.dirty === false, "success: dirty cleared");
  ok(!w.bodyClasses.has("bm-dirty"), "success: dot cleared");
  ok(w.btn.disabled === false, "success: button re-enabled");
  ok(w.btn.dataset.state === "saved" &&
     w.btn.textContent === "✓ 已儲存",
    "success: brief ✓ 已儲存 on the button");
  ok(w.btn.attrs["aria-busy"] === "false", "success: aria-busy=false");
  ok(w.toasts.includes("已儲存"), "success: existing toast kept");
  ok(w.opens.length === 0, "success: exit waits for the saved flash");
  w.runTimers(650);
  ok(w.opens.length === 1 && w.opens[0] === false,
    "success: build mode exits after the flash");
  w.runTimers(1600);
  ok(w.state === "idle" && w.btn.textContent === "套用場景",
    "saved state reverts to the normal label");
}

// --- edit during the saved flash cancels exit + flash ---
{
  const w = makeWorld(() => Promise.resolve(null));
  w.bmMarkDirty();
  await w.bmSave(true);
  w.bmMarkDirty();
  ok(w.btn.dataset.state === "idle" &&
     w.btn.attrs["aria-label"] === "套用場景（有未儲存變更）",
    "edit during saved flash: dirty indicator returns at once");
  w.runTimers(650);
  ok(w.opens.length === 0, "edit during saved flash: exit cancelled");
}

// --- edit during saving: only the sent version counts as saved ---
{
  let resolveSave;
  const w = makeWorld(() => new Promise((r) => { resolveSave = r; }));
  w.bmMarkDirty();
  const p = w.bmSave(true);
  w.editItem(); /* build edit while the request is in flight */
  resolveSave(null);
  ok(await p === true, "edit-during-save: bmSave resolves true");
  ok(w.dirty === true,
    "edit-during-save: newer edit stays dirty after success");
  ok(w.bodyClasses.has("bm-dirty"),
    "edit-during-save: dot retained after success");
  ok(w.btn.dataset.state === "idle" &&
     w.btn.attrs["aria-label"] === "套用場景（有未儲存變更）",
    "edit-during-save: no saved flash over unsaved work");
  ok(w.toasts.includes("已儲存，仲有未儲存變更"),
    "edit-during-save: toast names the remaining changes");
  w.runTimers(650);
  ok(w.opens.length === 0, "edit-during-save: stays in build mode");
}

// --- failure: dirty + dot retained, button usable, toast kept ---
{
  const w = makeWorld(() => Promise.reject(new Error("boom")));
  w.bmMarkDirty();
  ok(await w.bmSave(true) === false, "failure: bmSave resolves false");
  ok(w.dirty === true, "failure: dirty retained");
  ok(w.bodyClasses.has("bm-dirty"), "failure: dot retained");
  ok(w.btn.disabled === false, "failure: button re-enabled");
  ok(w.btn.dataset.state === "idle" &&
     w.btn.attrs["aria-label"] === "套用場景（有未儲存變更）",
    "failure: label back to 有未儲存變更");
  ok(w.toasts.some((t) => t.startsWith("儲存失敗：") && t.length > 5),
    "failure: toast shows the server rejection reason");
  ok(w.live.textContent.startsWith("儲存失敗"),
    "failure: aria-live announces the failure");
  ok(w.opens.length === 0, "failure: stays in build mode");
}

// --- dirty sources stay the existing edit points only ---
{
  const calls = (scene.match(/bmMarkDirty\(\)/g) || []).length;
  ok(calls >= 11, `bmMarkDirty wired at edit points (${calls} refs)`);
  const search = scene.slice(scene.indexOf("if(bmSearchEl){"),
    scene.indexOf("if(bmSearchEl){") + 600);
  ok(!search.includes("bmMarkDirty"),
    "catalogue search does not mark dirty");
  ok(scene.includes("bmDirty=JSON.stringify(bmItems)!==bmSavedSnapshot"),
    "undo/redo recompute dirty against the saved snapshot");
  ok(scene.includes('id="bmSaveLive"') &&
     scene.includes('aria-live="polite"'),
    "visually-hidden aria-live save announcer in HUD markup");
}

// --- CSS: dot everywhere, phone glyphs, motion + hover gating ---
{
  const tail = css.slice(css.lastIndexOf("Unsaved-changes indicator"));
  ok(tail.includes('body.bm-dirty #bmSave::after'),
    "dirty dot rule present (not phone-only)");
  ok(!tail.slice(0, tail.indexOf("@media")).includes("max-width"),
    "dot rule is unconditional across desktop/tablet/mobile");
  ok(tail.includes("pointer-events:none"),
    "dot never eats the touch target");
  ok(tail.includes('#bmSave[data-state="saving"]::before'),
    "phone icon button shows the saving glyph");
  ok(tail.includes('#bmSave[data-state="saved"]::before'),
    "phone icon button shows the saved glyph");
  ok(tail.includes("@media (prefers-reduced-motion:no-preference)"),
    "dot pulse only under no-preference");
  ok(tail.includes("@media (prefers-reduced-motion:reduce)") &&
     tail.includes("animation:none!important"),
    "reduced motion: static dot, no pulse");
  ok(tail.includes("@media (hover:hover) and (pointer:fine)"),
    "hover feedback gated to hover-capable devices");
  ok(tail.includes(".bmSrOnly{position:absolute"),
    "live region is visually hidden (no extra row)");
  ok(css.includes("button:focus-visible"),
    "focus-visible ring retained");
}

if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("all save-dirty-state checks passed");
