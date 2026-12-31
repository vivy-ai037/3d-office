// Local dev server (Arch/Omarchy): serves client/dist + POST /actions
// against a local SQLite file. Bind localhost only by default.
import { existsSync } from "node:fs";
import { join, normalize } from "node:path";
import { Actions } from "../server/src/actions";
import { dbPath, importSeed, openDb, root } from "./db";

const { sqlite, db } = openDb();
console.log("seed:", importSeed(sqlite));
const ctx: any = { db: () => db, invalidateQueries: () => {} };
const dist = join(root, "client", "dist");
const port = Number(process.env.PORT || 8788);
const hostname = process.env.HOST || "127.0.0.1";

Bun.serve({
  port, hostname,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/actions" && req.method === "POST") {
      try {
        const { action, args } = await req.json() as any;
        const def = (Actions as any)[String(action).toLowerCase()] ??
          Object.entries(Actions).find(([k]) => k.toLowerCase() === String(action).toLowerCase())?.[1];
        if (!def?.handler) return Response.json({ error: `unknown action ${action}` }, { status: 404 });
        const parsed = def.request ? def.request.parse(args ?? {}) : args;
        return Response.json(await def.handler(ctx, parsed));
      } catch (e: any) {
        return Response.json({ error: String(e?.message || e) }, { status: 400 });
      }
    }
    const rel = url.pathname === "/" ? "index.html" : normalize(url.pathname).replace(/^\/+/, "");
    const file = Bun.file(join(dist, rel));
    if (existsSync(join(dist, rel)) && !rel.includes("..")) return new Response(file);
    return new Response(Bun.file(join(dist, "index.html")));
  },
});
console.log(`3D Office local: http://${hostname}:${port}  db=${dbPath}`);
