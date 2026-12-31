// Build-catalogue consistency check (phase 1-3, 2026-12-29;
// data/engine split 2026-12-30: BM_KINDS now lives in
// client/src/office/catalog.ts, palette in palette.ts).
// Fails (exit 1) if the client catalogue (BM_KINDS), the server kind
// enum, the server catalogue set (BM_CATALOG), the floor-kind lists,
// or the 3D builders (bmBuildAdded branches) drift apart; if the
// kind-id snapshot (ids + order) changes; or if a data file gains an
// import (engine/Three/DOM) or scene.ts redefines the data inline.
// Run: node scripts/check-catalog-consistency.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
const catalog = readFileSync(join(root, "client/src/office/catalog.ts"), "utf8");
const palette = readFileSync(join(root, "client/src/office/palette.ts"), "utf8");
const actors = readFileSync(join(root, "client/src/office/actors.ts"), "utf8");
const defaultLayout = readFileSync(
  join(root, "client/src/office/default-layout.ts"), "utf8");
const actions = readFileSync(join(root, "server/src/actions.ts"), "utf8");

const quoted = (text) => [...text.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);

function block(source, startMarker, endMarker) {
  const a = source.indexOf(startMarker);
  if (a < 0) throw new Error(`missing marker: ${startMarker}`);
  const b = source.indexOf(endMarker, a);
  if (b < 0) throw new Error(`missing end marker after: ${startMarker}`);
  return source.slice(a, b);
}

// Client catalogue kinds + categories.
const kindsBlock = block(catalog, "export const BM_KINDS", "\n};");
const clientKinds = [...kindsBlock.matchAll(/^ {2}([a-z_]+):\{label:/gm)].map(
  (m) => m[1],
);
const clientCats = [...kindsBlock.matchAll(/cat:'([^']+)'/g)].map((m) => m[1]);

// Server kind enum (minus the built-in-only "decor" and the legacy
// "room": saved scenes may still hold room pieces, but the catalogue
// no longer offers a prebuilt room — players build piece by piece).
const enumBlock = block(actions, "kind: z.enum([", "]),");
const enumKinds = quoted(enumBlock).filter(
  (k) => k !== "decor" && k !== "room",
);

// Server catalogue set, expanding ...BM_FLOOR_KINDS.
const floorBlock = block(actions, "const BM_FLOOR_KINDS = new Set([", "]);");
const serverFloors = quoted(floorBlock);
const catalogBlock = block(actions, "const BM_CATALOG = new Set([", "]);");
const serverCatalog = [
  ...new Set([...quoted(catalogBlock), ...serverFloors]),
];

// Client floor kinds.
const clientFloorBlock = block(catalog, "export const BM_FLOOR_KIND", "};");
const clientFloors = [...clientFloorBlock.matchAll(/([a-z_]+):1/g)].map(
  (m) => m[1],
);

// Builder branches inside bmBuildAdded.
const builderBlock = block(scene, "function bmBuildAdded(item,opts){", "\nfunction bmApplyToScene()");
const builderKinds = [
  ...new Set(
    [...builderBlock.matchAll(/item\.kind==='([a-z_]+)'/g)]
      .map((m) => m[1])
      .filter((k) => k !== "room"), // legacy room builder, not catalogue
  ),
];

function compare(name, a, b) {
  const onlyA = a.filter((k) => !b.includes(k));
  const onlyB = b.filter((k) => !a.includes(k));
  if (onlyA.length || onlyB.length) {
    failed = true;
    console.error(
      `MISMATCH ${name}: only-in-first=[${onlyA.join(",")}] only-in-second=[${onlyB.join(",")}]`,
    );
  } else {
    console.log(`ok ${name}: ${a.length} kinds`);
  }
}

let failed = false;
// Catalogue original sizes: client BM_KINDS w/d vs server
// BM_CATALOG_SIZE (the size lock table, Leo 2026-12-30).
const clientSizes = Object.fromEntries(
  [...kindsBlock.matchAll(/^ {2}([a-z_]+):\{label:'[^']*',w:([0-9.]+),d:([0-9.]+),/gm)]
    .map((m) => [m[1], `${m[2]}x${m[3]}`]),
);
const sizeBlock = block(actions, "const BM_CATALOG_SIZE", "\n};");
const serverSizes = Object.fromEntries(
  [...sizeBlock.matchAll(/([a-z_]+): \{ w: ([0-9.]+), d: ([0-9.]+) \}/g)]
    .map((m) => [m[1], `${m[2]}x${m[3]}`]),
);
const sizeDrift = clientKinds.filter(
  (k) => clientSizes[k] !== serverSizes[k],
);
if (sizeDrift.length || Object.keys(serverSizes).length !== clientKinds.length) {
  failed = true;
  console.error(
    `MISMATCH catalogue sizes: drift=[${sizeDrift.map(
      (k) => `${k} client=${clientSizes[k]} server=${serverSizes[k]}`,
    ).join(",")}] serverCount=${Object.keys(serverSizes).length}`,
  );
} else {
  console.log(`ok catalogue sizes BM_KINDS vs BM_CATALOG_SIZE: ${clientKinds.length} kinds`);
}

compare("BM_KINDS vs server enum", clientKinds, enumKinds);
compare("BM_KINDS vs BM_CATALOG", clientKinds, serverCatalog);
compare("BM_KINDS vs bmBuildAdded builders", clientKinds, builderKinds);
compare("client vs server floor kinds", clientFloors, serverFloors);

const cats = [...new Set(clientCats)];
console.log(
  `categories: ${cats
    .map((c) => `${c} ${clientCats.filter((x) => x === c).length}`)
    .join(" / ")} (total ${clientKinds.length})`,
);
if (new Set(clientKinds).size !== clientKinds.length) {
  failed = true;
  console.error("MISMATCH duplicate kinds in BM_KINDS");
}

// Kind-id snapshot: ids AND catalogue order are frozen. Adding,
// removing or reordering a kind must update this list deliberately
// (together with the server enum/catalogue/size lock + a builder).
const EXPECTED_KINDS = [
  "wall", "doorwall", "door", "glasswall", "wall_cream_panel",
  "wall_glass_mint", "wall_wood_slat", "pillar", "stairs",
  "railing", "curtain", "floor", "floor_oak", "floor_dark",
  "floor_white", "floor_marble", "floor_tatami", "floor_stone",
  "floor_grass", "floor_sand", "floor_concrete", "floor_carpet",
  "desk", "chair", "workstation", "pc_desk", "reception_counter",
  "task_board",
  "whiteboard", "bookshelf", "counter", "printer", "tv", "sofa",
  "armchair", "cat_chair", "table", "bed", "smallbed", "wardrobe",
  "fridge", "sink", "toilet", "bathtub", "aquarium", "fireplace",
  "vending", "pooltable", "piano", "coffee_machine", "microwave",
  "water_dispenser", "snack_rack", "fountain", "bench", "cherry_tree",
  "flowerbed", "tree", "plant", "rug", "lamp", "pendant_light",
  "sign", "screen", "painting", "mirror", "clock", "telescope", "nook_lamp", "nook_coffee",
  "nook_planter", "nook_journal", "toilet_men_sign", "toilet_women_sign",
];
if (JSON.stringify(clientKinds) !== JSON.stringify(EXPECTED_KINDS)) {
  failed = true;
  console.error(
    `MISMATCH kind-id snapshot: got [${clientKinds.join(",")}]`,
  );
} else {
  console.log(`ok kind-id snapshot: ${EXPECTED_KINDS.length} kinds in order`);
}

// Data/engine split guardrails: data files import nothing (no
// engine/Three/DOM, so no import cycle is possible), and scene.ts
// imports the data instead of redefining it inline.
for (const [name, src] of [["catalog.ts", catalog], ["palette.ts", palette],
                           ["actors.ts", actors],
                           ["default-layout.ts", defaultLayout]]) {
  if (/^\s*import[\s({]/m.test(src) || /\brequire\s*\(/.test(src)) {
    failed = true;
    console.error(`MISMATCH ${name} must not import anything (pure data)`);
  } else {
    console.log(`ok ${name}: no imports (pure data)`);
  }
}
for (const [label, pattern] of [
  ["scene imports palette.ts", /from "\.\/palette"/],
  ["scene imports catalog.ts", /from "\.\/catalog"/],
  ["scene imports actors.ts", /from "\.\/actors"/],
  ["scene imports default-layout.ts", /from "\.\/default-layout"/],
]) {
  if (!pattern.test(scene)) {
    failed = true;
    console.error(`MISMATCH ${label}: import missing in scene.ts`);
  } else {
    console.log(`ok ${label}`);
  }
}
for (const name of ["BM_KINDS", "BM_NONSOLID", "BM_FLOOR_KIND", "BM_TABS",
                    "BM_FINE", "BM_FLOOR_REQ"]) {
  if (new RegExp(`var ${name}=`).test(scene)) {
    failed = true;
    console.error(`MISMATCH scene.ts redefines ${name} inline (belongs in catalog.ts)`);
  }
}
if (/var C=\{|var skyStops=\[/.test(scene)) {
  failed = true;
  console.error("MISMATCH scene.ts redefines palette inline (belongs in palette.ts)");
}
// Actors + default-layout snapshot (data/engine split, 2026-12-30):
// actor ids/order and every tuning value, plus the 10 fixed default
// placements (id/kind/x/z/w/d/exist, in order), are frozen. Retuning
// a character or moving a default piece updates this snapshot in the
// same edit; scene.ts must not carry the values inline any more.
const actorRows = [...actors.matchAll(
  /^ {2}(ceo|coo|vivy):\{speed:([0-9.]+),moving:(true|false),phase:([0-9.]+),sitting:(true|false),atDesk:(true|false),faceYaw:(Math\.PI|[0-9.]+),sitY:([0-9.]+),waveArm:'(ceo|coo|vivy)',startX:(-?[0-9.]+),startZ:(-?[0-9.]+)\},$/gm,
)].map((m) => m.slice(1).join("|"));
const EXPECTED_ACTORS = [
  "ceo|2.7|false|0|true|true|Math.PI|0.52|ceo|7.6|-5.05",
  "coo|2.5|false|2.1|true|true|Math.PI|0.42|coo|-7.5|-5.25",
  "vivy|2.6|false|4.2|false|false|0.15|0.42|vivy|0.8|3.4",
];
if (JSON.stringify(actorRows) !== JSON.stringify(EXPECTED_ACTORS)) {
  failed = true;
  console.error(`MISMATCH actor snapshot: got [${actorRows.join("; ")}]`);
} else {
  console.log(`ok actor snapshot: ${EXPECTED_ACTORS.length} actors in order`);
}
const layoutRows = [...defaultLayout.matchAll(
  /^ {2}\{id:'([^']+)',kind:'([^']+)',label:'[^']*',x:(-?[0-9.]+),z:(-?[0-9.]+),w:([0-9.]+),d:([0-9.]+),rot:0,exist:'([^']+)',hidden:false\},$/gm,
)].map((m) => m.slice(1).join("|"));
const EXPECTED_LAYOUT = [
  "exist:ceoRoom|room|6.65|-5.35|12.7|6.27|ceoRoom",
  "exist:meetRoom|room|10.15|1.8|5.2|5.2|meetRoom",
  "exist:coffeeRoom|room|-9.95|3.25|5.5|4.1|coffeeRoom",
  "exist:pantryRoom|room|-4.35|7.05|5.5|2.75|pantryRoom",
  "exist:ceoDesk|desk|7.6|-6.2|3.1|1.35|ceoDesk",
  "exist:leoDesk|desk|-7.5|-6.4|2.7|1.25|leoDesk",
  "exist:collabTable|table|3.4|-5.4|2.9|2.9|collabTable",
  "exist:sofa|sofa|-9.85|4.35|3.6|1.3|sofa",
  "exist:coffeeTable|table|-9.85|2.95|1.25|1.25|coffeeTable",
  "exist:coffeeCounter|table|-12.5|3.2|1.05|2.75|coffeeCounter",
];
if (JSON.stringify(layoutRows) !== JSON.stringify(EXPECTED_LAYOUT)) {
  failed = true;
  console.error(
    `MISMATCH default-layout snapshot: ${layoutRows.length} rows [${layoutRows.join("; ")}]`);
} else {
  console.log(`ok default-layout snapshot: ${EXPECTED_LAYOUT.length} fixed pieces in order`);
}
for (const [label, pattern] of [
  ["actor tuning inline in scene.ts", /speed:(2\.7|2\.5|2\.6),queue:/],
  ["default placement inline in scene.ts", /it\('exist:(ceoRoom|meetRoom|coffeeRoom|pantryRoom|ceoDesk|leoDesk|collabTable|sofa|coffeeTable|coffeeCounter)'/],
]) {
  if (pattern.test(scene)) {
    failed = true;
    console.error(`MISMATCH ${label} (belongs in actors.ts / default-layout.ts)`);
  } else {
    console.log(`ok no ${label}`);
  }
}
process.exit(failed ? 1 : 0);
