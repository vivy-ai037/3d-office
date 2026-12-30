// Deterministic pixel-clarity guardrail (2026-12-30).
//
// Root cause of the pixelated phone picture: the old adaptive steps
// were [null,1.5,1.25,1,0.75], ONE frame over 400ms (a GLB-decode or
// texture-upload hitch) jumped straight to ratio 0.75, and quality
// never recovered. This check parses the real constants out of
// scene.ts and asserts, for representative viewports:
//
//   phone   390x844  DPR3 -> initial ratio 2, backing 780x1688
//   tablet  820x1180 DPR2 -> initial ratio 2, backing 1640x2360
//   desktop 1440x900 DPR1 -> initial ratio 1, backing 1440x900
//   desktop 1440x900 DPR2 -> initial ratio 2, backing 2880x1800
//
// Degradation: step 1 sheds shadow/frame-rate only (ratio intact),
// step 2 caps ratio at the 1.5 soft floor, step 3 (1.25 absolute
// floor) needs extreme sustained slowness or a software renderer.
// No step may go below min(DPR,1.25). Thresholds are time-sustained
// with recovery hysteresis (24ms up vs 90ms down).
//
// Run: node scripts/check-pixel-ratio.mjs
import { readFileSync } from "node:fs";

const scene = readFileSync(
  new URL("../client/src/office/scene.ts", import.meta.url), "utf8");

let failures = 0;
function check(name, cond, detail = "") {
  console.log(`${cond ? "ok" : "FAIL"} ${name} ${detail}`);
  if (!cond) failures++;
}
function numConst(name) {
  const m = scene.match(new RegExp(`var ${name}=([0-9.]+);`));
  return m ? Number(m[1]) : NaN;
}

const CAP = numConst("PIXEL_RATIO_CAP");
const SOFT = numConst("PIXEL_RATIO_SOFT_FLOOR");
const FLOOR = numConst("PIXEL_RATIO_FLOOR");
check("cap = 2 (full device capability, sane cap)", CAP === 2, `cap=${CAP}`);
check("soft floor = 1.5 (phone/tablet normal degradation limit)",
  SOFT === 1.5, `soft=${SOFT}`);
check("absolute floor = 1.25 (never pixelated)", FLOOR === 1.25,
  `floor=${FLOOR}`);

// Ratio caps per step, resolved from the source array.
const capsMatch = scene.match(/var QUALITY_RATIO_CAPS=\[([^\]]+)\];/);
const caps = capsMatch
  ? capsMatch[1].split(",").map((s) => {
      s = s.trim();
      if (s === "null") return null;
      if (s === "PIXEL_RATIO_SOFT_FLOOR") return SOFT;
      if (s === "PIXEL_RATIO_FLOOR") return FLOOR;
      return Number(s);
    })
  : [];
check("4 quality steps", caps.length === 4, `caps=${JSON.stringify(caps)}`);
check("step 1 keeps ratio (shadow/fps shed first)", caps[1] === null);
check("step 2 = soft floor 1.5", caps[2] === SOFT);
check("step 3 = absolute floor 1.25", caps[3] === FLOOR);
check("no step below absolute floor",
  caps.every((c) => c === null || c >= FLOOR));

// Shadow / frame-rate shed tables.
function numArray(name) {
  const m = scene.match(new RegExp(`var ${name}=\\[([0-9,]+)\\];`));
  return m ? m[1].split(",").map(Number) : [];
}
const shadow = numArray("QUALITY_SHADOW_EVERY");
const frameMs = numArray("QUALITY_FRAME_MS");
check("shadow refresh sheds per step 4/8/12/16",
  JSON.stringify(shadow) === "[4,8,12,16]", JSON.stringify(shadow));
check("frame interval sheds per step 33/50/50/100ms",
  JSON.stringify(frameMs) === "[33,50,50,100]", JSON.stringify(frameMs));

// Representative viewports: initial + per-step ratio and backing.
function ratioFor(step, dpr) {
  const cap = caps[step] ?? CAP;
  return Math.max(Math.min(dpr, cap), Math.min(dpr, FLOOR));
}
const viewports = [
  { name: "phone 390x844 DPR3", w: 390, h: 844, dpr: 3, initial: 2 },
  { name: "tablet 820x1180 DPR2", w: 820, h: 1180, dpr: 2, initial: 2 },
  { name: "desktop 1440x900 DPR1", w: 1440, h: 900, dpr: 1, initial: 1 },
  { name: "desktop 1440x900 DPR2", w: 1440, h: 900, dpr: 2, initial: 2 },
];
for (const v of viewports) {
  const rows = caps.map((_, step) => {
    const r = ratioFor(step, v.dpr);
    return `step${step} ratio=${r} backing=${Math.round(v.w * r)}x${Math.round(v.h * r)}`;
  });
  console.log(`  ${v.name}: ${rows.join(" | ")}`);
  check(`${v.name}: initial ratio ${v.initial}`,
    ratioFor(0, v.dpr) === v.initial);
  check(`${v.name}: step1 ratio unchanged`,
    ratioFor(1, v.dpr) === ratioFor(0, v.dpr));
  check(`${v.name}: never below min(DPR,1.25)`,
    caps.every((_, s) => ratioFor(s, v.dpr) >= Math.min(v.dpr, FLOOR)));
  if (v.dpr >= 2) {
    check(`${v.name}: normal degradation stops at 1.5`,
      ratioFor(2, v.dpr) === 1.5);
    check(`${v.name}: extreme floor is 1.25, not lower`,
      ratioFor(3, v.dpr) === 1.25);
  }
}

// Thresholds: sustained, extreme-gated, hysteresis recovery.
const SLOW = numConst("QUALITY_SLOW_MS");
const SLOW_SUSTAIN = numConst("QUALITY_SLOW_SUSTAIN_MS");
const EXTREME = numConst("QUALITY_EXTREME_MS");
const EXTREME_SUSTAIN = numConst("QUALITY_EXTREME_SUSTAIN_MS");
const RECOVER = numConst("QUALITY_RECOVER_MS");
const RECOVER_SUSTAIN = numConst("QUALITY_RECOVER_SUSTAIN_MS");
console.log(`  thresholds: slow EMA>${SLOW}ms for ${SLOW_SUSTAIN}ms; ` +
  `extreme EMA>${EXTREME}ms for ${EXTREME_SUSTAIN}ms (step3 gate); ` +
  `recover EMA<${RECOVER}ms for ${RECOVER_SUSTAIN}ms`);
check("slow threshold 90ms sustained 3000ms",
  SLOW === 90 && SLOW_SUSTAIN === 3000);
check("extreme threshold 200ms sustained 6000ms gates step 3",
  EXTREME === 200 && EXTREME_SUSTAIN === 6000
  && scene.includes("now-qualityExtremeSince>=QUALITY_EXTREME_SUSTAIN_MS"));
check("recovery hysteresis: 24ms << 90ms, sustained 8000ms",
  RECOVER === 24 && RECOVER < SLOW && RECOVER_SUSTAIN === 8000
  && scene.includes("applyQualityStep(qualityStep-1)"));
check("no one-frame jump to lowest step (old >400ms bug)",
  !/costMs>400/.test(scene) && !/QUALITY_STEPS=\[null,1\.5,1\.25,1,0\.75\]/
    .test(scene));
check("single spikes clamped in EMA",
  scene.includes("Math.min(costMs,250)"));
check("software renderer pinned at lowest step (1.25, not 0.75)",
  scene.includes("qualityPinned=true")
  && /swiftshader\|llvmpipe\|software/.test(scene));

// Canvas alignment: backing = CSS x ratio on resize/rotation/DPR.
check("applyPixelRatio sets ratio + container CSS size together",
  /function applyPixelRatio\(\)\{[^}]*setPixelRatio\(pixelRatioForStep\(qualityStep\)\)[^}]*setSize\(container\.clientWidth/.test(scene));
check("layout key includes DPR (zoom/monitor change re-aligns)",
  scene.includes("window.devicePixelRatio||1)\n    +'/'+qualityStep")
  || /key=[^;]*devicePixelRatio/.test(scene));
check("resize + orientationchange both re-layout",
  scene.includes("addEventListener('resize',layoutScene)")
  && scene.includes("addEventListener('orientationchange'"));

// Anisotropy: renderer max capped at 8 (canvas + character textures).
check("canvas texture anisotropy min(8, renderer max)",
  scene.includes("tx.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy()||1)"));
check("character texture anisotropy capped at 8",
  scene.includes("tex.anisotropy=Math.min(8,maxAnisotropy,"));

console.log(failures ? `\n${failures} FAILURES` : "\nall pixel-ratio checks passed");
process.exit(failures ? 1 : 0);
