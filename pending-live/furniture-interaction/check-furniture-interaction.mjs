// Deterministic check: furniture interaction + chair ownership
// (Leo 2026-12-31). Pure rules run for real against seats.ts and
// furniture-interaction.ts; the server build-rule segment and the
// client save-payload filter are extracted from source and run;
// scene wiring is asserted as source contracts (raycast/card/DOM
// need a real device — Leo's refresh is that test).
// Copy to scripts/ in the Live source tree, then:
//   bun scripts/check-furniture-interaction.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  seatOwnerOf, canSitOn, assignSeatOwner, playerSeatOwner,
  isOwnershipKind,
} from "../client/src/office/seats.ts";
import {
  FI_PEOPLE, classifyInteraction, interactionEligibility,
  toiletGender, lampEffectiveLevel, lampOverrideExpired,
  nextLampOverride, doorManualToggle, DOOR_MANUAL_HOLD_MS,
} from "../client/src/office/furniture-interaction.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
const actions = readFileSync(join(root, "server/src/actions.ts"), "utf8");

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
}
const item = (id, kind, label, x = 0, z = 0, w = 1, d = 1, extra = {}) =>
  ({ id, kind, label, x, z, w, d, rot: 0, exist: null, hidden: false, ...extra });

// --- player setting priority (design: 玩家設定 > 推斷 > 鄰近繼承) ---
const ceoDesk = item("d1", "desk", "CEO房枱", 0, 0, 2, 1);
const ceoChair = item("c1", "chair", "CEO椅面向枱", 0, -1);
const plainChair = item("c2", "chair", "會議椅", 10, 10);
const ceoSofa = item("s1", "sofa", "CEO休息梳化", 20, 20, 2.5, 1);
let items = [ceoDesk, ceoChair, plainChair, ceoSofa];

check("old scene (no seatOwner) keeps inference",
  seatOwnerOf(ceoChair, items) === "ceo"
  && playerSeatOwner(ceoChair) === undefined);
check("invalid seatOwner value is ignored (compat)",
  playerSeatOwner({ ...plainChair, seatOwner: "boss" }) === undefined
  && seatOwnerOf({ ...plainChair, seatOwner: "boss" }, items) === null);

const assigned = { ...plainChair, seatOwner: "vivy" };
check("player setting beats label inference",
  seatOwnerOf({ ...ceoChair, seatOwner: "coo" }, items) === "coo"
  && canSitOn("coo", { ...ceoChair, seatOwner: "coo" }, items)
  && !canSitOn("ceo", { ...ceoChair, seatOwner: "coo" }, items));
check("explicit public beats label + adjacency + private zone",
  seatOwnerOf({ ...ceoChair, seatOwner: "public" }, items) === null
  && canSitOn("vivy", { ...ceoChair, seatOwner: "public" }, items)
  && canSitOn("coo", { ...ceoSofa, seatOwner: "public" }, items));
const nearAssignedDesk = item("c3", "chair", "椅", 30, 31);
const assignedDesk = item("d2", "desk", "枱", 30, 30, 2, 1,
  { seatOwner: "vivy" });
check("unlabelled chair inherits assigned neighbour's owner",
  seatOwnerOf(nearAssignedDesk, [assignedDesk, nearAssignedDesk]) === "vivy");
const publicDesk = { ...ceoDesk, seatOwner: "public" };
check("public neighbour lends no owner",
  seatOwnerOf(item("c4", "chair", "椅", 0, -1),
    [publicDesk, item("c4", "chair", "椅", 0, -1)]) === null);

// --- one main chair per person ---
items = [ceoDesk, { ...ceoChair }, { ...plainChair },
  item("c5", "armchair", "單人梳化", 14, 14)];
let res = assignSeatOwner(items, "c2", "ceo");
check("assigning a new main chair demotes the inferred old one",
  res.demotedIds.join() === "c1"
  && items.find((i) => i.id === "c1").seatOwner === "public"
  && items.find((i) => i.id === "c2").seatOwner === "ceo"
  && seatOwnerOf(items.find((i) => i.id === "c1"), items) === null);
check("desk keeps its inferred owner beside the new chair",
  seatOwnerOf(ceoDesk, items) === "ceo"
  && !("seatOwner" in ceoDesk));
res = assignSeatOwner(items, "c5", "ceo");
check("reassigning again demotes the player-set chair too",
  res.demotedIds.join() === "c2"
  && items.filter((i) => i.seatOwner === "ceo").length === 1);
res = assignSeatOwner(items, "c5", "public");
check("setting public leaves the person with no player main chair",
  items.every((i) => i.seatOwner !== "ceo"));
res = assignSeatOwner(items, "c2", null);
check("clearing a setting returns to inference",
  !("seatOwner" in items.find((i) => i.id === "c2")));
check("unknown id assigns nothing", assignSeatOwner(items, "nope", "ceo") === null);
check("ownership kinds are chair-like, not desks",
  isOwnershipKind("sofa") && isOwnershipKind("bench")
  && !isOwnershipKind("desk") && !isOwnershipKind("workstation")
  && !isOwnershipKind("wall"));

// --- eligibility: exclusive / occupied / gender, with reasons ---
const locks = { "c2:0": "coo" };
check("exclusive chair greys others with reason",
  interactionEligibility("coo", assigned, items, {}).ok === false
  && interactionEligibility("coo", assigned, items, {}).reason
    === "Vivy 專屬"
  && interactionEligibility("vivy", assigned, items, {}).ok);
check("occupied single chair greys everyone else",
  interactionEligibility("ceo", plainChair, items, locks).reason
    === "有人坐緊"
  && interactionEligibility("coo", plainChair, items, locks).ok);
const sofa = item("s2", "sofa", "梳化", 0, 0, 2.5, 1);
check("sofa with a free slot stays callable (whole-item ownership)",
  interactionEligibility("ceo", sofa, items, { "s2:0": "coo" }).ok
  && !interactionEligibility("ceo", sofa, items,
    { "s2:0": "coo", "s2:1": "vivy" }).ok);
const ladies = item("t1", "toilet", "女廁馬桶", 0, 0, 0.5, 1);
const gents = item("t2", "toilet", "男廁馬桶", 2, 0, 0.5, 1);
const plainToilet = item("t3", "toilet", "馬桶", 4, 0, 0.5, 1);
check("gendered toilets route Vivy / CEO+COO",
  toiletGender(ladies) === "female" && toiletGender(gents) === "male"
  && !interactionEligibility("ceo", ladies, items, {}).ok
  && interactionEligibility("vivy", ladies, items, {}).ok
  && !interactionEligibility("vivy", gents, items, {}).ok
  && interactionEligibility("coo", gents, items, {}).ok
  && interactionEligibility("ceo", plainToilet, items, {}).ok);

// --- classification ---
check("interaction groups cover seat/work/use/view/toilet/lamp/door",
  classifyInteraction({ kind: "sofa" }).group === "seat"
  && classifyInteraction({ kind: "desk" }).group === "work"
  && classifyInteraction({ kind: "fridge" }).group === "use"
  && classifyInteraction({ kind: "piano" }).verb === "去彈"
  && classifyInteraction({ kind: "toilet" }).group === "toilet"
  && classifyInteraction({ kind: "lamp" }).group === "lamp"
  && classifyInteraction({ kind: "pendant_light" }).group === "lamp"
  && classifyInteraction({ kind: "door" }).group === "door");
check("walls/floors/decor/nook_lamp open no card",
  classifyInteraction({ kind: "wall" }) === null
  && classifyInteraction({ kind: "floor_oak" }) === null
  && classifyInteraction({ kind: "nook_lamp" }) === null
  && classifyInteraction({ kind: "rug" }) === null);
check("all three character buttons", FI_PEOPLE.length === 3
  && FI_PEOPLE.map((p) => p.who).join() === "ceo,coo,vivy");

// --- lamp manual override state machine ---
check("manual on in daytime, expires at nightfall",
  (() => {
    const ov = nextLampOverride(false, 0);
    return ov.on === true && ov.phase === "day"
      && lampEffectiveLevel(0, ov) === 1
      && lampEffectiveLevel(0.4, ov) === 1
      && lampOverrideExpired(ov, 0.9)
      && lampEffectiveLevel(0.9, ov) === 0.9;
  })());
check("manual off at night, expires at dawn",
  (() => {
    const ov = nextLampOverride(true, 1);
    return ov.on === false && ov.phase === "night"
      && lampEffectiveLevel(1, ov) === 0
      && lampEffectiveLevel(0.1, ov) === 0.1;
  })());
check("toggling back to auto clears the override",
  nextLampOverride(true, 0) === null
  && nextLampOverride(false, 1) === null);

// --- door manual toggle ---
check("door manual open holds 5s, toggle again closes",
  doorManualToggle("closed", 1000).action === "open"
  && doorManualToggle("closed", 1000).manualUntil
    === 1000 + DOOR_MANUAL_HOLD_MS
  && doorManualToggle("open", 2000).action === "close"
  && doorManualToggle("closing", 2000).action === "open");

// --- server: schema keeps seatOwner, rules enforce one main chair ---
check("server schema accepts seatOwner (not stripped by zod)",
  actions.includes(
    'seatOwner: z.enum(["ceo", "coo", "vivy", "public"]).nullable().optional()'));
const segStart = actions.indexOf("const BM_FINE =");
const segEnd = actions.indexOf("function assertBuildRules(");
if (segStart < 0 || segEnd < 0) throw new Error("server segment not found");
const seg = actions.slice(segStart, segEnd)
  .replace(/: Record<string, \{ w: number; d: number \}>/, "")
  .replace(/: \[number, number\]\[\]/g, "")
  .replace(/ as \[number, number\]/g, "")
  .replace(/ as const/g, "")
  .replace(/new (Set|Map)<[^>]+>\(\)/g, "new $1()")
  .replace(/: (LayoutItems|LayoutItem|boolean|string\[\]|number)/g, "");
const server = new Function(`${seg}\nreturn { buildRuleViolations };`)();
const baseChair = (id, x) => item(id, "chair", "會議椅", x, 5);
const baseline = [baseChair("a", -10), baseChair("b", -8)];
check("server: one player main chair saves (owner-only change)",
  server.buildRuleViolations(
    [{ ...baseline[0], seatOwner: "ceo" }, baseline[1]], baseline,
  ).length === 0);
check("server: two main chairs for one person reject the save",
  server.buildRuleViolations(
    [{ ...baseline[0], seatOwner: "ceo" },
     { ...baseline[1], seatOwner: "ceo" }], baseline,
  ).some((m) => m.includes("一人只可以一張主櫈")));
check("server: seatOwner on a wall rejects",
  server.buildRuleViolations(
    [item("w1", "wall", "牆", 0, 0, 2, 0.5, { seatOwner: "ceo" })],
    [item("w1", "wall", "牆", 0, 0, 2, 0.5)],
  ).some((m) => m.includes("唔可以 set seatOwner")));
check("seatOwner survives the scene JSON round-trip",
  JSON.parse(JSON.stringify({ ...baseline[0], seatOwner: "public" }))
    .seatOwner === "public");

// --- client save payload keeps seatOwner ---
const fnStart = scene.indexOf("function bmSavePayload(){");
let depth = 0, fnEnd = -1;
for (let i = scene.indexOf("{", fnStart); i < scene.length; i++) {
  if (scene[i] === "{") depth++;
  else if (scene[i] === "}" && --depth === 0) { fnEnd = i + 1; break; }
}
const bmSavePayload = new Function("bmItems", "bmServerItemIds",
  `${scene.slice(fnStart, fnEnd)}\nreturn bmSavePayload;`)(
  [{ ...baseline[0], seatOwner: "vivy" }], {});
check("bmSavePayload sends seatOwner with the scene items",
  bmSavePayload()[0].seatOwner === "vivy");

// --- scene wiring contracts ---
check("short-click gate unchanged, drag closes card, no mis-trigger",
  scene.includes("dx*dx+dy*dy>121||performance.now()-downTime>600")
  && scene.includes("fiCloseCard();return; /* was a camera drag"));
check("non-build click raycasts furniture via bmPick + classify",
  scene.includes("var pk=bmPick(e);")
  && scene.includes("classifyInteraction(pk.item)")
  && scene.includes("fiOpenCard(pk.item)"));
check("tap again / blank closes the card",
  scene.includes("if(fiSelectedId===item.id){fiCloseCard();return;}")
  && scene.includes("fiCloseCard();placeGuest(e);return;"));
check("call reuses command path with targetItemId",
  scene.includes("function executeCharCommand(who,cmd,cx,cz,targetItemId)")
  && scene.includes("itemSpotFor(who,visibleItem(targetItemId))")
  && scene.includes("executeCharCommand(who,'use-item',null,null,item.id)"));
check("desk call sits neighbouring chair, else stands",
  scene.includes("chairSpot.use=item.kind")
  && scene.includes("stand.key=item.id+':stand'"));
check("ownership row in card and build selected panel",
  scene.includes("+fiOwnerRowHtml(item)\n    +'</div>'")
  && scene.includes("fiWireOwnerRow(bmSelEl,item);")
  && scene.includes("fiWireOwnerRow(fiCardEl,item);"));
check("non-build ownership change saves immediately",
  scene.includes("bmToast(msg+'，儲存緊…');\n    bmSave(false);"));
check("duplicate chair does not inherit ownership",
  scene.includes("delete copy.seatOwner;"));
check("lamp fixtures carry itemId, override beats auto in pool",
  scene.includes("{kind:'lamp',itemId:item.id,")
  && scene.includes("{kind:'pendant_light',itemId:item.id,")
  && scene.includes("light.intensity=fix.intensity*fix.eff;"));
check("door manual hold respected by auto-close paths",
  scene.includes("&&!(grp.manualUntil>now)")
  && scene.includes("!doorWaiterNear(grp)&&!(grp.manualUntil>now)"));
check("card buttons are touch-sized (>=44px) and bottom-anchored",
  scene.includes("min-height:44px")
  && scene.includes("bottom:calc(14px + env(safe-area-inset-bottom,0px))"));
check("usableSpots honours player public/exclusive",
  scene.includes("var setting=playerSeatOwner(item);")
  && scene.includes("if(setting!=='public'&&setting!==who)return;"));

if (failures) { console.error(`${failures} check(s) failed`); process.exit(1); }
console.log("furniture interaction checks: all pass");
