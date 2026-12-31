import { writeFileSync } from "node:fs";
import { exportSeed, importSeed, openDb, seedPath } from "./db";
const cmd = process.argv[2];
const { sqlite } = openDb();
if (cmd === "import") console.log(importSeed(sqlite, process.argv.includes("--force")));
else if (cmd === "export") {
  const out = process.argv[3] || seedPath;
  writeFileSync(out, JSON.stringify(exportSeed(sqlite), null, 1));
  console.log("exported", out);
} else { console.error("usage: bun local/cli.ts import [--force] | export [path]"); process.exit(1); }
