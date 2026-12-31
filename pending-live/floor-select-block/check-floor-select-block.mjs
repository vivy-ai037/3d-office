// Deterministic check: in build mode a floor/ground layer must not
// be picked when a non-floor item covers the clicked floor point
// (Leo 2026-12-31: 地板上有物品就禁點選地板,避免誤揀地板).
// Uncovered floor stays pickable; Alt stays the deliberate
// ground-layer pick so Alt+drag still moves the floor.
// Copy to scripts/ in the Live source tree, then run with node.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
const cam = await import(
  pathToFileURL(join(root, "client/src/office/camera.js")).href);

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ": " + detail : ""}`);
  if (!ok) failures++;
}

// --- pure pick resolution (camera.js) ---
const resolve = cam.resolveFloorPick;
check("resolveFloorPick exported from camera.js",
  typeof resolve === "function");
const cand = (id, kind, covers, exist) =>
  ({ item: { id, kind, exist }, covers });
const pickedId = (cands, alt = false) =>
  resolve ? (resolve(cands, alt)?.item?.id ?? null) : "<missing>";

if (typeof resolve === "function") {
  // Covered floor: the item on top wins, whatever the ground kind.
  for (const kind of ["floor", "floor_oak", "floor_grass", "room", "rug"]) {
    check(`covered ${kind} not picked, desk on top picked`,
      pickedId([cand("g", kind, true), cand("desk1", "desk", true)])
        === "desk1");
  }
  check("covered base plate (exist prop1) not picked",
    pickedId([cand("plate", "decor", true, "prop1"),
      cand("chair1", "chair", true)]) === "chair1");
  check("first covering item in ray order wins",
    pickedId([cand("g", "floor", true), cand("sofa1", "sofa", true),
      cand("lamp1", "lamp", true)]) === "sofa1");
  check("non-covering item behind does not block floor",
    pickedId([cand("g", "floor", true), cand("desk1", "desk", false),
      cand("chair1", "chair", true)]) === "chair1");

  // Uncovered floor: original behaviour.
  check("uncovered floor still picked",
    pickedId([cand("g", "floor", true)]) === "g");
  check("floor with only non-covering items still picked",
    pickedId([cand("g", "floor", true), cand("desk1", "desk", false)])
      === "g");
  check("floor over another floor layer stays first floor",
    pickedId([cand("g", "floor", true), cand("g2", "rug", true)]) === "g");
  check("no candidates picks nothing", pickedId([]) === null);

  // Non-floor first hit: unchanged (furniture mesh nearer the ray).
  check("furniture first hit unchanged",
    pickedId([cand("desk1", "desk", true), cand("g", "floor", true)])
      === "desk1");

  // Alt is the deliberate ground-layer pick (Alt+drag moves floor).
  check("Alt+click still picks covered floor",
    pickedId([cand("g", "floor", true), cand("desk1", "desk", true)], true)
      === "g");

  // Routing integration: resolved pick + existing pointerRoute.
  const route = (pickId, kind, selected, alt) => cam.pointerRoute({
    build: true, ghost: false, ghostHit: false,
    pick: pickId ? { item: { id: pickId, kind } } : null,
    selected, alt, button: 0, shift: false, pointerType: "mouse" });
  check("covered floor click routes as unselected desk (rotate-pending)",
    route(pickedId([cand("g", "floor", true),
      cand("desk1", "desk", true)]), "desk", null, false)
      === "rotate-pending");
  check("selected desk drag still moves piece",
    route("desk1", "desk", "desk1", false) === "piece");
  check("Alt+drag selected floor still moves ground layer",
    route(pickedId([cand("g", "floor", true),
      cand("desk1", "desk", true)], true), "floor", "g", true)
      === "piece");
  check("uncovered floor drag still rotates camera",
    route("g", "floor", "g", false) === "rotate-pending");
}

// --- scene.ts wiring ---
check("scene imports resolveFloorPick",
  src.includes("import { touchCamera, isGroundKind, pointerRoute, "
    + "resolveFloorPick } from './camera.js';"));
check("coverage tested against first hit point footprint",
  src.includes("covers:bmPointInRect(p.x,p.z,c.item,0)"));
check("bmPick resolves candidates with Alt passthrough",
  src.includes("bmResolveCandidates(cands,!!(e&&e.altKey))"));
check("hover resolves candidates the same way as click",
  src.includes("bmResolveCandidates(cands,!!q.alt)"));
check("faded near-wall still excluded from candidates",
  src.includes("nearWallUnits.some(function(u){")
  && src.includes("u.id===item.id&&u.cur<0.5;}))continue;"));
const pickStart = src.indexOf("function bmPick(e){");
const pickBody = pickStart < 0 ? "" : src.slice(pickStart, pickStart + 1600);
check("resize handles still win before floor resolution",
  pickBody.indexOf("bmHandleHits") >= 0
  && pickBody.indexOf("bmHandleHits")
    < pickBody.indexOf("bmResolveCandidates"));
check("pointer routing call unchanged",
  src.includes("var route=pointerRoute({build:true,ghost:false,pick:pick,"));

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("floor select block checks: all pass");
