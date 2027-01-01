// Local dev server (Arch/Omarchy): serves client/dist + POST /actions
// against a local SQLite file. Bound to 0.0.0.0 when HOST set (Tailscale access).
// WebSocket /ws broadcasts state/layout changes for real-time sync.
import { existsSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { Actions } from "../server/src/actions";
import { dbPath, importSeed, openDb, root } from "./db";

const { sqlite, db } = openDb();
console.log("seed:", importSeed(sqlite));
const ctx: any = { db: () => db, invalidateQueries: () => {} };
const dist = join(root, "client", "dist");
const port = Number(process.env.PORT || 8788);
const hostname = process.env.HOST || "127.0.0.1";

// --- WebSocket real-time sync ---
const wsClients = new Set<any>();
function broadcast(event: string, data: any) {
  const msg = JSON.stringify({ event, data, timestamp: Date.now() });
  for (const ws of wsClients) {
    try { ws.send(msg); } catch {}
  }
}
function getFullState() {
  const peopleRows = sqlite.query("SELECT * FROM people").all() as any[];
  const people: Record<string, any> = {};
  for (const row of peopleRows) {
    people[row.who] = { quota: row.quota, status: row.working, updatedAt: row.updated_at };
  }
  const tasks = sqlite.query("SELECT * FROM tasks ORDER BY sort").all();
  const presenceRows = sqlite.query("SELECT * FROM presence").all() as any[];
  const layoutRows = sqlite.query("SELECT * FROM layout LIMIT 1").all() as any[];
  return {
    ceo: people.ceo || { quota: null, status: null, updatedAt: new Date().toISOString() },
    coo: people.coo || { quota: null, status: null, updatedAt: new Date().toISOString() },
    vivy: people.vivy || { quota: null, status: null, updatedAt: new Date().toISOString() },
    tasks,
    presence: presenceRows.map((p: any) => ({ role: p.name || p.role, self: false })),
    layout: layoutRows[0] || null,
    serverTime: new Date().toISOString(),
  };
}

Bun.serve({
  port, hostname,
  async fetch(req, server) {
    const url = new URL(req.url);

    if (url.pathname === "/ws") {
      const upgraded = server.upgrade(req, { data: { url } });
      if (!upgraded) return new Response("Upgrade failed", { status: 400 });
      return;
    }

    if (url.pathname === "/actions" && req.method === "POST") {
      try {
        const { action, args } = await req.json() as any;
        const def = (Actions as any)[String(action).toLowerCase()] ??
          Object.entries(Actions).find(([k]) => k.toLowerCase() === String(action).toLowerCase())?.[1];
        if (!def?.handler) return Response.json({ error: `unknown action ${action}` }, { status: 404 });
        const parsed = def.request ? def.request.parse(args ?? {}) : args;
        const result = await def.handler(ctx, parsed);

        if (["updateQuota", "setStatus", "replaceTasks", "setCommand", "saveLayout", "heartbeat"].includes(action)) {
          broadcast("state", getFullState());
        }
        if (action === "saveLayout") {
          broadcast("layout", { layout: args.items });
        }
        return Response.json(result);
      } catch (e: any) {
        return Response.json({ error: String(e?.message || e) }, { status: 400 });
      }
    }
    const rel = url.pathname === "/" ? "index.html" : normalize(url.pathname).replace(/^\/+/, "");
    const file = Bun.file(join(dist, rel));
    if (existsSync(join(dist, rel)) && !rel.includes("..")) return new Response(file);
    // Only document navigations may fall back to the SPA. Missing JS, CSS,
    // GLB and API requests must not receive HTML with a misleading HTTP 200.
    if (req.method === "GET" && !extname(url.pathname) &&
        !url.pathname.startsWith("/assets/") && url.pathname !== "/actions" &&
        req.headers.get("accept")?.includes("text/html")) {
      return new Response(Bun.file(join(dist, "index.html")));
    }
    return new Response("Not found", { status: 404 });
  },
  websocket: {
    open(ws) {
      wsClients.add(ws);
      try {
        ws.send(JSON.stringify({ event: "init", data: getFullState() }));
      } catch (err) {
        console.error("[WS] init state error:", err);
      }
    },
    close(ws) { wsClients.delete(ws); },
    message(ws, message) {
      try {
        const { event } = JSON.parse(message.toString());
        if (event === "ping") ws.send(JSON.stringify({ event: "pong" }));
      } catch {}
    },
  },
});
console.log(`3D Office local: http://${hostname}:${port}  db=${dbPath}  WS=/ws`);
