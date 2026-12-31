// Deterministic quota no-data check (2026-12-30): real DB values
// read 11:23 HKT — CEO quota=60 (written 2026-12-30 00:40 HKT),
// COO quota=62 (00:40 HKT), Vivy quota=null (never written).
// Asserts the null branch says 未有數據 with no % anywhere, the
// value branch shows the real figure, and no hard-coded quota
// poses as current data before the server snapshot arrives.
import {quotaColor,defaults} from "../client/src/office/dashboard.js";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../client/src/office/scene.ts", import.meta.url), "utf8");
const markup = readFileSync(new URL("../client/src/office/markup.ts", import.meta.url), "utf8");
let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}

// Overhead sprite: null branch vs value branch.
const q0 = src.indexOf("function quotaBar");
const q1 = src.indexOf("var ceoQuota=", q0);
const quotaFn = src.slice(q0, q1);
const nullBranch = quotaFn.slice(quotaFn.indexOf("if(pct===null)"),
  quotaFn.indexOf("}else{", quotaFn.indexOf("if(pct===null)")));
const valueBranch = quotaFn.slice(quotaFn.indexOf("}else{", quotaFn.indexOf("if(pct===null)")));
check("null branch shows 未有數據", nullBranch.includes("fillText('未有數據'"));
const nullCode = nullBranch.replace(/\/\*[\s\S]*?\*\//g, "");
check("null branch shows no %", !nullCode.includes("%"),
  "no percent sign in the no-data drawing code (comments excluded)");
check("null branch bar is empty grey track (no hatch fill)",
  nullBranch.includes("fillStyle='#e3e8ec'") && !nullBranch.includes("for(var sx"));
check("value branch shows real pct with %", valueBranch.includes("fillText(pct+'%'"));
check("value branch colour rules kept (green/yellow/red)",
  valueBranch.includes('selectedColor(pct)') && [0,19,20,49,50,100].map(quotaColor).join() === [defaults.low,defaults.low,defaults.mid,defaults.mid,defaults.high,defaults.high].join());

// No invented starting figures: all three bars + liveState start
// null and only the server snapshot writes real values.
check("all quota bars start null (no hard-coded 74/100)",
  src.includes("var ceoQuota=quotaBar(null)")
  && src.includes("var leoQuota=quotaBar(null)")
  && src.includes("var vivyQuota=quotaBar(null)")
  && !src.includes("quotaBar(74)") && !src.includes("quotaBar(100)"));
check("liveState quotas start null",
  src.includes("liveState={ceoQuota:null,cooQuota:null,vivyQuota:null"));
check("markup chips start as 未有數據, no stale %",
  markup.includes("額度未有數據")
  && !markup.includes("額度 74%") && !markup.includes("額度 100%"));

// Chip + sync line wording.
check("Vivy chip null branch says 額度未有數據, no %",
  src.includes("創意總監 · 額度未有數據'"));
check("panel null wording has no % (compact person rows)",
  src.includes("el(who+'QuotaVal').textContent='未有數據'")
  && !src.includes("指令 #'+liveState"));
check("real value still auto-restores normal display",
  src.includes("liveState.vivyQuota=v;vivyQuota.userData.setQuota(v)")
  && src.includes("創意總監 · 額度 '+v+'%'"));

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("ok quota null = 未有數據 (no fake %), real values display as-is");
