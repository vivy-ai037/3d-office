// Build-catalogue consistency check (phase 1-3, 2026-12-29).
// Fails (exit 1) if the client catalogue (BM_KINDS), the server kind
// enum, the server catalogue set (BM_CATALOG), the floor-kind lists,
// or the 3D builders (bmBuildAdded branches) drift apart.
// Run: node scripts/check-catalog-consistency.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scene = readFileSync(join(root, "client/src/office/scene.ts"), "utf8");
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
const kindsBlock = block(scene, "var BM_KINDS={", "\n};");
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
const clientFloorBlock = block(scene, "var BM_FLOOR_KIND={", "};");
const clientFloors = [...clientFloorBlock.matchAll(/([a-z_]+):1/g)].map(
  (m) => m[1],
);

// Builder branches inside bmBuildAdded.
const builderBlock = block(scene, "function bmBuildAdded(item){", "\nfunction bmApplyToScene()");
const builderKinds = [
  ...new Set(
    [...builderBlock.matchAll(/item\.kind==='([a-z_]+)'/g)]
      .map((m) => m[1])
      .filter((k) => k !== "room"), // legacy room builder, not catalogue
  ),
];

let failed = false;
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
process.exit(failed ? 1 : 0);
