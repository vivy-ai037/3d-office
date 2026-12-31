// Deterministic check for the catalogue dock-clearance rounds
// (2026-12-31 Leo phone screenshots: first 目錄跌咗落去，卡下半截
// 俾底部黑 dock 切走； then a 96px hard floor lifted the sheet
// 102px and 個目錄放得太高). Phone catalogue sheet must sit just
// above the dock using the shell's own --bottom-padding clearance
// (copied from .hatch-space-root onto the body-appended build HUD,
// refreshed on resize/rotate and root style/class changes), with
// NO hard floor double-counting the dock.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "client/src/office/office.css"), "utf8");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");

let failures = 0;
function ok(cond, label) {
  console.log(`${cond ? "ok" : "FAIL"} ${label}`);
  if (!cond) failures++;
}

// Sheet bottom = 6px + max(safe-area, shell --bottom-padding):
// just above the dock when present, 貼近底部 when not.
const dockRule =
  ".bmBottom{bottom:calc(6px + max(env(safe-area-inset-bottom,0px),\n" +
  "    var(--bottom-padding,0px)))}";
ok(css.includes(dockRule),
  "phone catalogue bottom = 6px + max(safe-area, --bottom-padding)");
ok(!css.includes("var(--bottom-padding,0px),96px)"),
  "no 96px hard floor double-counting the dock (was 102px lift)");

// The rule must come after the earlier phone sheet rules so it
// wins at equal specificity, and stay phone-scoped (desktop side
// catalogue untouched).
ok(css.lastIndexOf(dockRule) > css.indexOf("body.bm-sheet-half #bmCatalogWrap{height:98px}"),
  "dock-clearance rule overrides the earlier phone sheet offset");
ok(css.includes("#bmCatalogBar{width:236px;height:100%"),
  "desktop side catalogue CSS untouched");

// Build toast shares the same clearance (no floor) so it stays
// the same distance above the lowered sheet.
ok(css.includes("#bmToast{bottom:calc(196px + max(env(safe-area-inset-bottom,0px),\n    var(--bottom-padding,0px)))}"),
  "phone build toast shares the dock clearance, no floor");

// Shell --bottom-padding is copied from .hatch-space-root onto the
// body-appended build HUD (it cannot inherit across), refreshed on
// resize/rotate and when the shell toggles it (dock show/hide).
ok(scene.includes("function bmSyncBottomPadding(){"),
  "scene copies shell --bottom-padding into the build HUD");
ok(scene.includes("bmHud.style.setProperty('--bottom-padding',bp);"),
  "copied value is set on #buildHud");
ok(scene.includes("window.addEventListener('resize',bmSyncBottomPadding);")
  && scene.includes("window.addEventListener('orientationchange',bmSyncBottomPadding);"),
  "copy refreshes on resize and orientation change");
ok(scene.includes("new MutationObserver(bmSyncBottomPadding)"),
  "copy refreshes when shell toggles --bottom-padding (dock show/hide)");

if (failures) {
  console.error(`\n${failures} check(s) FAILED`);
  process.exit(1);
}
console.log("\nall catalogue dock-clearance checks passed");
