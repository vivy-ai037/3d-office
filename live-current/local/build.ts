// Local client build (no Muse SDK): Bun bundle + Tailwind CLI.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "./db";

const dist = join(root, "client", "dist");
mkdirSync(dist, { recursive: true });
const result = await Bun.build({
  entrypoints: [join(root, "client", "src", "main.tsx")],
  outdir: dist, target: "browser", minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
});
if (!result.success) { console.error(result.logs); process.exit(1); }
const css = Bun.spawnSync(["./node_modules/.bin/tailwindcss", "-i", join(root, "client/src/theme.css"), "-o", join(dist, "theme.css"), "--minify"], { cwd: root });
if (css.exitCode !== 0) { console.error(css.stderr.toString()); process.exit(1); }
let html = readFileSync(join(root, "client", "index.html"), "utf8")
  .replace("./src/main.tsx", "./main.js")
  .replace("</head>", '<link rel="stylesheet" href="./theme.css"><link rel="stylesheet" href="./main.css"></head>');
writeFileSync(join(dist, "index.html"), html);
console.log("built client/dist");
