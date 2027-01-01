// Local client build: Vite production build + Tailwind CLI
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "./db";
import { build } from "vite";

const dist = join(root, "client", "dist");
mkdirSync(dist, { recursive: true });

// Vite production build
await build({
  root: join(root, "client"),
  configFile: join(root, "client", "vite.config.ts"),
  mode: "production",
});

// Tailwind CSS
const { spawnSync } = await import("node:child_process");
const css = spawnSync("./node_modules/.bin/tailwindcss", [
  "-i", join(root, "client/src/theme.css"),
  "-o", join(dist, "theme.css"),
  "--minify"
], { cwd: root, stdio: "inherit" });
if (css.status !== 0) process.exit(1);

// Inject CSS links into index.html
let html = readFileSync(join(root, "client/index.html"), "utf8")
  .replace("./src/main.tsx", "./main.js")
  .replace("</head>", '<link rel="stylesheet" href="./theme.css"><link rel="stylesheet" href="./main.css"></head>');
writeFileSync(join(dist, "index.html"), html);

console.log("built client/dist");
