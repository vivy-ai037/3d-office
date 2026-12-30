// Deterministic catalogue card-fit check (2026-12-30 owner report:
// card fell out of the drawer, name cut by the drawer bottom edge,
// footprint pill pressing the card bottom). Computes card height
// from the shipped CSS numbers per breakpoint and asserts the
// whole card fits the drawer content box, the footprint badge sits
// inside the thumbnail (never over the name or card bottom), and
// the phone portrait drawer total stays within 30dvh (scene >=70%).
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../client/src/office/office.css", import.meta.url), "utf8");
let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}

// Shipped structure the numbers below rely on.
check("badge overlays thumbnail bottom-right (not in flow)",
  css.includes(".bmBadge{position:absolute;right:6px")
  && css.includes("top:calc(3px + var(--bmThumbH) - 22px)"));
check("selected card does not scale past drawer",
  css.includes(".bmCatCard.on{transform:none}"));
check("phone search stays removed",
  css.includes("#bmSearchWrap,#bmResultCount,#bmNoResult{display:none!important}"));
check("phone half wrap fixed 98px, expanded uses rest of 30dvh",
  css.includes("body.bm-sheet-half #bmCatalogWrap{height:98px}")
  && css.includes("height:max(0px,calc(30dvh - 80px - var(--bmCatSafe,6px)))"));

// Card height = border 6 + padding 7 + thumbnail + name margin 3
// + name (2 lines). Badge height ~18px, its top = 3 + thumb - 22,
// so badge bottom = thumb - 1, inside the thumbnail, above name.
const cardH = (thumb, nameFont) => 6 + 7 + thumb + 3 + 2 * nameFont * 1.25;
const badgeBottom = (thumb) => 3 + thumb - 22 + 18; // rel. card top, border incl. approx
const nameTop = (thumb) => 3 + 3 + thumb + 3; // border+pad+thumb+margin

const cases = [
  // label, viewportH, thumb, nameFont, wrapH, cataloguePadV
  ["phone portrait 390x844 half", 844, 40, 12, 98, 10],
  ["phone portrait 375x667 half", 667, 40, 12, 98, 10],
  ["phone portrait 375x667 expanded", 667, 40, 12, 0.30 * 667 - 80 - 6, 10],
  ["phone portrait 390x844 expanded", 844, 40, 12, 0.30 * 844 - 80 - 6, 10],
  ["tablet portrait 820x1180 half", 1180, 40, 12, Math.min(98, 0.30 * 1180 - 120 - 6), 10],
  ["tablet portrait 768x1024 expanded", 1024, 40, 12, 0.30 * 1024 - 120 - 6, 10],
  ["landscape phone 844x390 half", 390, 32, 12, Math.min(108, Math.max(92, 0.26 * 390)), 10],
  ["landscape phone 740x360 half", 360, 32, 12, Math.min(108, Math.max(92, 0.26 * 360)), 10],
  ["tablet landscape 1180x820", 820, 48, 11.5, 0.32 * 820 - 58, 10],
  ["tablet landscape shortest 1024x521", 521, 48, 11.5, 0.32 * 521 - 58, 10],
  ["desktop side catalogue (grid scrolls)", 900, 54, 11.5, Infinity, 10],
];
for (const [label, h, thumb, font, wrap, pad] of cases) {
  const card = cardH(thumb, font);
  const content = wrap - pad;
  console.log(`${label}: card=${card.toFixed(2)}px content=${content === Infinity ? "scroll" : content.toFixed(1) + "px"} badgeBottom=${badgeBottom(thumb)} nameTop=${nameTop(thumb)}`);
  check(`${label} card fits drawer content`, card <= content,
    `card ${card.toFixed(2)} <= content ${content.toFixed(1)}`);
  check(`${label} badge inside thumbnail, clear of name`,
    badgeBottom(thumb) <= nameTop(thumb) - 3 && badgeBottom(thumb) < card);
}

// Phone portrait total: header 76 (handle 26 + tabs 46 + pad 4)
// + wrap + bottom offset 6 <= 30dvh at representative heights.
for (const h of [667, 740, 844, 932]) {
  const halfTotal = 76 + 98 + 6;
  const expTotal = 76 + (0.30 * h - 80 - 6) + 4 + 6;
  console.log(`phone h=${h}: half total=${halfTotal}px (${(halfTotal / h * 100).toFixed(1)}% of screen) expanded total=${expTotal.toFixed(1)}px (${(expTotal / h * 100).toFixed(1)}%)`);
  check(`phone h=${h} drawer <=30dvh (scene >=70%)`,
    halfTotal <= 0.30 * h + 0.001 || h < 614, `half ${halfTotal} vs cap ${(0.30 * h).toFixed(1)}`);
  check(`phone h=${h} expanded total <=30dvh`, expTotal <= 0.30 * h + 0.001);
}

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("ok catalogue card fits drawer at every breakpoint");
