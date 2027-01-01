// Deterministic check for the 2026-12-31 套用場景儲存失敗 fix:
// officeScenesSync merges built-in defaults into a from-scratch
// scene (v9, 800 items) as hidden `exist` placeholders; saving used
// to send them back and the server size-lock check rejected the
// whole save as new built-ins. Runs the REAL server
// buildRuleViolations + stripMergedHiddenDefaults and the REAL
// client bmSavePayload extracted from source. No DB is touched.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const actions = readFileSync(join(root, "server/src/actions.ts"), "utf8");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
const responsive = readFileSync(join(root, "client/src/office/responsive.css"), "utf8");
const markup = readFileSync(join(root, "client/src/office/markup.ts"), "utf8");

let failures = 0;
function ok(cond, label) {
  console.log(`${cond ? "ok" : "FAIL"} ${label}`);
  if (!cond) failures++;
}

// --- extract the real server rule segment, strip TS annotations ---
const segStart = actions.indexOf("const BM_FINE =");
const segEnd = actions.indexOf("function assertBuildRules(");
if (segStart < 0 || segEnd < 0) throw new Error("server rule segment not found");
let seg = actions.slice(segStart, segEnd);
seg = seg
  .replace(/: Record<string, \{ w: number; d: number \}>/, "")
  .replace(/: \[number, number\]\[\]/g, "")
  .replace(/ as \[number, number\]/g, "")
  .replace(/ as const/g, "")
  .replace(/new (Set|Map)<[^>]+>\(\)/g, "new $1()")
  .replace(/: (LayoutItems|LayoutItem|boolean|string\[\]|number)/g, "");
const server = new Function(
  `${seg}\nreturn { buildRuleViolations, stripMergedHiddenDefaults };`,
)();

// --- extract the real client payload filter ---
const fnStart = scene.indexOf("function bmSavePayload(){");
if (fnStart < 0) throw new Error("bmSavePayload not found");
let depth = 0, fnEnd = -1;
for (let i = scene.indexOf("{", fnStart); i < scene.length; i++) {
  if (scene[i] === "{") depth++;
  else if (scene[i] === "}" && --depth === 0) { fnEnd = i + 1; break; }
}
const bmSavePayloadSrc = scene.slice(fnStart, fnEnd);

// --- simulate v9: 800 stored items + merged hidden defaults + nook ---
const baseline = Array.from({ length: 800 }, (_, i) => ({
  id: `v9-${String(i + 1).padStart(3, "0")}`, kind: "floor", style: "oak",
  label: "地板", x: -22 + (i % 40), z: -16 + Math.floor(i / 40),
  w: 2, d: 2, rot: 0, exist: null, hidden: false,
}));
const merged = Array.from({ length: 30 }, (_, i) => ({
  id: `exist:prop${i + 1}`, kind: "decor", label: "擺設",
  x: i, z: 0, w: 1, d: 1, rot: 0, exist: `prop${i + 1}`, hidden: true,
}));
const nook = {
  id: "nook-test-1", kind: "nook_lamp", label: "蘑菇枱燈",
  x: 0.25, z: 0.25, w: 0.5, d: 0.5, rot: 0, exist: null, hidden: false,
};
const fullPayload = [...baseline, ...merged, nook];

// 1. Reproduce the bug: the old payload is rejected wholesale.
{
  const v = server.buildRuleViolations(fullPayload, baseline);
  ok(v.length === 30 && v.every((m) => m.includes("新嘅內置件")),
    `old payload rejected: ${v.length} merged-default violations (bug repro)`);
}
// 2. Server strip: placeholders dropped, save passes, nothing extra written.
{
  const items = server.stripMergedHiddenDefaults(fullPayload, baseline);
  const v = server.buildRuleViolations(items, baseline);
  ok(items.length === 801, `stripped payload is 800 + 1 nook = ${items.length}`);
  ok(!items.some((i) => i.exist), "no merged placeholder is written into the scene");
  ok(v.length === 0, `stripped payload passes build rules (${v.length} violations)`);
}
// 3. Client payload filter: same result before it leaves the page.
{
  const bmServerItemIds = {};
  baseline.forEach((i) => { bmServerItemIds[i.id] = true; });
  const bmSavePayload = new Function(
    "bmItems", "bmServerItemIds",
    `${bmSavePayloadSrc}\nreturn bmSavePayload;`,
  )(fullPayload, bmServerItemIds);
  const items = bmSavePayload();
  ok(items.length === 801 && items.some((i) => i.id === "nook-test-1"),
    "client bmSavePayload sends 801 items incl. the nook prop");
  ok(server.buildRuleViolations(items, baseline).length === 0,
    "client payload passes server build rules");
}
// 4. Rules not weakened: visible new built-in still rejected.
{
  const items = [...baseline, { ...merged[0], hidden: false }];
  const v = server.buildRuleViolations(
    server.stripMergedHiddenDefaults(items, baseline), baseline);
  ok(v.length === 1 && v[0].includes("新嘅內置件"),
    "visible new exist piece still rejected");
}
// 5. Size lock intact: resizing an existing piece still rejected.
{
  const items = baseline.map((i, idx) =>
    idx === 0 ? { ...i, w: 3, x: i.x + 0.5 } : i);
  const v = server.buildRuleViolations(items, baseline);
  ok(v.some((m) => m.includes("尺寸") && m.includes("鎖死")),
    "resizing an existing item still rejected by size lock");
}
// 6. Size lock intact: new catalogue item at wrong size rejected.
{
  const items = [...baseline, {
    id: "desk-bad", kind: "desk", label: "書枱",
    x: 0, z: 0, w: 3, d: 1, rot: 0, exist: null, hidden: false,
  }];
  const v = server.buildRuleViolations(items, baseline);
  ok(v.some((m) => m.includes("目錄原本大小")),
    "new desk at non-catalogue size still rejected");
}
// 7. A hidden exist piece already stored is kept, not stripped.
{
  const stored = [...baseline, { ...merged[0] }];
  const items = server.stripMergedHiddenDefaults(stored, stored);
  ok(items.length === 801, "stored hidden exist piece is preserved");
}
// 8. Wiring: both save paths filter, toast shows the server reason,
//    dock tap handler is capture-phase for all three characters.
ok(scene.includes("__officeLayoutSave(bmClone(bmSavePayload()))"),
  "bmSave sends bmSavePayload()");
ok(scene.includes("__officeSceneSave(name,bmClone(bmSavePayload()))"),
  "scene save sends bmSavePayload()");
ok(scene.includes("bmToast('儲存失敗：'+reason)"),
  "save toast shows the server rejection reason");
ok(actions.includes("stripMergedHiddenDefaults(args.items, baseline)"),
  "server strips merged defaults in save handlers");
ok(scene.includes("document.addEventListener('pointerup'") &&
   scene.includes("dockItemOf(e)") && scene.includes("dockFocus(b.dataset.char)"),
  "dock avatar/name tap handler is capture-phase with dedupe");
for (const who of ["ceo", "coo", "vivy"]) {
  ok(markup.includes(`data-char=\\"${who}\\"`), `dock item present: ${who}`);
}
ok(responsive.includes("#charDock{z-index:40}"),
  "dock sits above top bar/panel overlays (z-index 40)");

// 9. Unchanged round-trip: 801 stored items + merged hidden
//    defaults save back to exactly the same 801 items/content.
{
  const stored = [...baseline, nook];
  const clientPayload = [...stored, ...merged];
  const items = server.stripMergedHiddenDefaults(clientPayload, stored);
  ok(items.length === 801
    && JSON.stringify(items) === JSON.stringify(stored)
    && server.buildRuleViolations(items, stored).length === 0,
    "unchanged 801 round-trip: count/content identical, 0 violations");
}
// 10. Adding legal pieces saves: 13 desk-nook props (Vivy list
//     shape: 0.5x0.5, 0.25 grid) + one pc_desk at catalogue size.
{
  const stored = [...baseline, nook];
  const nooks = Array.from({ length: 13 }, (_, i) => ({
    id: `nook-20261231-${String(i + 1).padStart(2, "0")}`,
    kind: ["nook_lamp", "nook_planter", "nook_journal", "nook_coffee"][i % 4],
    label: "擺設", x: -16.75 + i * 0.5, z: -13.25,
    w: 0.5, d: 0.5, rot: 0, exist: null, hidden: false,
  }));
  const pcDesk = {
    id: "pc-desk-test-1", kind: "pc_desk", label: "電腦辦公枱",
    x: 0, z: 0, w: 2, d: 1, rot: 0, exist: null, hidden: false,
  };
  const items = [...stored, ...nooks, pcDesk];
  const v = server.buildRuleViolations(items, stored);
  ok(items.length === 815 && v.length === 0,
    `801 + 13 nook + 1 pc_desk = ${items.length} saves clean (${v.length} violations)`);
}
// 11. Real violations still rejected WITH a named reason.
{
  const stored = [...baseline, nook];
  const bad = [...stored, {
    id: "pc-desk-bad", kind: "pc_desk", label: "電腦辦公枱",
    x: 0.3, z: 0, w: 3, d: 1, rot: 0, exist: null, hidden: false,
  }];
  const v = server.buildRuleViolations(bad, stored);
  ok(v.length >= 2 && v.some((m) => m.includes("目錄原本大小"))
    && v.some((m) => m.includes("格線")),
    `violating pc_desk rejected with reasons: ${v.join("；")}`);
}

if (failures) {
  console.error(`\n${failures} check(s) FAILED`);
  process.exit(1);
}
console.log("\nall save-merged-defaults checks passed");
