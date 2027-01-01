// Local client build: compile Tailwind, then let Vite own the complete output.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { build } from "vite";

const root = resolve(import.meta.dir, "..");
const client = join(root, "client");
const dist = join(client, "dist");
const theme = join(client, "src", "theme.css");
const temp = mkdtempSync(join(tmpdir(), "office-css-"));

try {
  const compiled = join(temp, "theme.css");
  const css = spawnSync(join(root, "node_modules/.bin/tailwindcss"), [
    "-i", theme, "-o", compiled, "--minify",
  ], { cwd: root, stdio: "inherit" });
  if (css.error) throw css.error;
  if (css.status !== 0) throw new Error("Tailwind compilation failed");
  const themeCss = readFileSync(compiled, "utf8");

  await build({
    root: client,
    configFile: join(client, "vite.config.ts"),
    mode: "production",
    build: { outDir: dist, emptyOutDir: true },
    plugins: [{
      name: "office-local-compiled-tailwind",
      enforce: "pre",
      load(id) {
        if (id === theme) return themeCss;
      },
    }],
  });
  // Vite's generated index.html already references the correct hashed JS/CSS.
  console.log("built client/dist");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
