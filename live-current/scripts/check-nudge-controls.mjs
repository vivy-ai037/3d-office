// Deterministic check for the build-mode precise-nudge D-pad:
// four direction buttons in the selected-item action bar, each
// labelled with direction + step (one grid cell = BM_CELL 0.5m,
// the arrow-key step), >=44px targets on desktop/tablet/mobile,
// validation + undo/save through the normal edit flow, keyboard
// arrows that never steal typing/IME keys, and focus retained
// across the re-render a successful nudge triggers.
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

// --- bmNudgeHtml: run the real function, inspect its markup ---
const start = scene.indexOf("function bmNudgeHtml(");
if (start < 0) throw new Error("bmNudgeHtml not found in scene.ts");
let depth = 0, end = -1;
for (let i = scene.indexOf("{", start); i < scene.length; i++) {
  if (scene[i] === "{") depth++;
  else if (scene[i] === "}" && --depth === 0) { end = i + 1; break; }
}
const bmNudgeHtml = new Function(
  `${scene.slice(start, end)}\nreturn bmNudgeHtml;`,
)();
const html = bmNudgeHtml("data-nudge",
  { up: "0,-1", left: "-1,0", right: "1,0", down: "0,1" }, "");
for (const [dir, arrow] of [["上", "↑"], ["左", "←"], ["右", "→"], ["下", "↓"]]) {
  ok(html.includes(`aria-label="向${dir}移一格（0.5 米）"`),
    `${dir} button aria-label names direction + 0.5m step`);
  ok(html.includes(`title="向${dir}移一格（0.5 米）"`),
    `${dir} button title names direction + 0.5m step`);
  ok(html.includes(`>${arrow}</button>`), `${dir} button shows ${arrow}`);
}
ok((html.match(/<button/g) || []).length === 4, "exactly four nudge buttons");
ok(html.includes('role="group"'), "D-pad is a labelled group");

// step in the label must match the real grid cell
ok(/var BM_CELL=0\.5;/.test(scene), "BM_CELL is 0.5 (label step is truthful)");

// --- bmNudge: validation, blocked toast, undo/save flow ---
const nudgeStart = scene.indexOf("function bmNudge(dx,dz,step){");
const nudge = scene.slice(nudgeStart, scene.indexOf("\nfunction bmClampCentre", nudgeStart));
ok(nudge.includes("bmPlacementReason(item,ignore)"),
  "nudge validates via bmPlacementReason (bounds/door/overlap/floor)");
ok(nudge.includes("bmGroupOverlapCount(item,carried)>startOverlap"),
  "room nudge checks carried contents do not overlap more (drag parity)");
ok(nudge.includes("bmSelReasonShow(reason)"),
  "blocked nudge shows the reason (toast + reason line), never silent");
ok(nudge.includes("bmPushHistory(before)") && nudge.includes("bmMarkDirty()"),
  "legal nudge enters undo history + dirty/save flow like a drag");

// --- focus retention + keyboard guards ---
ok(scene.includes(`'button[data-nudge="'+b.dataset.nudge+'"]'`)
  && scene.includes("again.focus({preventScroll:true})"),
  "focus restored to same direction button after re-render");
const keyStart = scene.indexOf("document.addEventListener('keydown',function(e){\n  if(e.isComposing)return;\n  if(bmTyping()){");
ok(keyStart >= 0, "arrow-key handler ignores IME composition + typing fields");
ok(scene.includes("else if(e.key==='ArrowUp')bmNudge(0,-1,step);"),
  "arrow keys still nudge the selected piece");

// --- CSS: >=44px everywhere, hover only where hover exists ---
const tail = css.slice(css.indexOf("Nudge D-pad round"));
ok(tail.includes("@media (pointer:fine) and (min-width:1024px)")
  && tail.includes("grid-template-columns:repeat(3,44px)"),
  "desktop D-pad cells are 44px (was 36px)");
ok(tail.includes("@media (pointer:coarse) and (orientation:landscape) and (min-height:521px)"),
  "tablet-landscape D-pad pinned at 44px");
ok(tail.includes("@media (hover:hover) and (pointer:fine)"),
  "nudge hover only under hover+fine pointer");
ok(tail.includes("touch-action:manipulation"),
  "rapid taps do not double-tap-zoom");
ok(tail.includes("@media (prefers-reduced-motion:reduce)"),
  "reduced-motion removes the nudge transition");

if (failures) {
  console.error(`\n${failures} nudge check(s) failed`);
  process.exit(1);
}
console.log("\nall nudge control checks passed");
