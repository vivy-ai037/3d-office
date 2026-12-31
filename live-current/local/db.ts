// Local-only runtime: SQLite file + migrations + scene seed import.
// Never used on the Muse host (real @hatch/space-sdk supplies DB there).
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import * as schema from "../server/src/schema";

export const root = join(import.meta.dir, "..");
export const dbPath = process.env.OFFICE_DB || join(root, "local", "office.db");
export const seedPath = process.env.OFFICE_SEED || join(root, "seed", "scene-export.json");

export function openDb(path = dbPath) {
  mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path, { create: true });
  sqlite.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;");
  migrate(sqlite);
  return { sqlite, db: drizzle(sqlite, { schema }) };
}

function migrate(sqlite: Database) {
  sqlite.exec("CREATE TABLE IF NOT EXISTS _local_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)");
  const done = new Set((sqlite.query("SELECT name FROM _local_migrations").all() as any[]).map((r) => r.name));
  for (const file of readdirSync(join(root, "drizzle")).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(file)) continue;
    const sql = readFileSync(join(root, "drizzle", file), "utf8");
    sqlite.transaction(() => {
      for (const stmt of sql.split("--> statement-breakpoint")) {
        if (stmt.trim()) sqlite.exec(stmt);
      }
      sqlite.query("INSERT INTO _local_migrations VALUES (?,?)").run(file, Date.now());
    })();
  }
}

export function importSeed(sqlite: Database, force = false) {
  if (!existsSync(seedPath)) throw new Error(`seed not found: ${seedPath}`);
  const seed = JSON.parse(readFileSync(seedPath, "utf8"));
  const items = seed.activeScene.items;
  if (!Array.isArray(items) || items.length !== seed.activeScene.itemCount)
    throw new Error("seed itemCount mismatch");
  const existing = sqlite.query("SELECT data FROM layout WHERE id=1").get() as any;
  if (existing && existing.data !== "[]" && !force)
    return { imported: false, reason: "layout already exists (use --force to overwrite)", items: JSON.parse(existing.data).length };
  const now = Date.now();
  sqlite.transaction(() => {
    sqlite.exec("DELETE FROM scenes; DELETE FROM layout;");
    sqlite.query("INSERT INTO scenes (id,name,data,is_preset,sort,created_at,updated_at) VALUES (1,'空場景','[]',1,0,?,?)").run(now, now);
    sqlite.query("INSERT INTO scenes (id,name,data,is_preset,sort,created_at,updated_at) VALUES (?,?,?,?,?, ?,?)")
      .run(seed.activeScene.id, seed.activeScene.name, JSON.stringify(items), 0, 10, now, now);
    sqlite.query("INSERT INTO layout (id,data,active_scene_id,updated_at) VALUES (1,?,?,?)")
      .run(JSON.stringify(items), seed.activeScene.id, now);
    const t = seed.theme;
    sqlite.query("INSERT INTO office_theme (id,low,mid,high,accent) VALUES (1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET low=excluded.low,mid=excluded.mid,high=excluded.high,accent=excluded.accent")
      .run(t.low, t.mid, t.high, t.accent);
  })();
  return { imported: true, items: items.length, activeSceneId: seed.activeScene.id };
}

export function exportSeed(sqlite: Database) {
  const layout = sqlite.query("SELECT data,active_scene_id,updated_at FROM layout WHERE id=1").get() as any;
  if (!layout) throw new Error("no layout in local DB");
  const items = JSON.parse(layout.data);
  const scene = sqlite.query("SELECT id,name FROM scenes WHERE id=?").get(layout.active_scene_id) as any;
  const theme = sqlite.query("SELECT low,mid,high,accent FROM office_theme WHERE id=1").get() as any;
  return {
    format: "3d-office-scene-export", version: 1,
    exportedAt: new Date().toISOString(), source: "local office.db export",
    activeSceneId: layout.active_scene_id,
    activeScene: { id: scene?.id ?? layout.active_scene_id, name: scene?.name ?? "local", itemCount: items.length, items },
    theme: theme ?? undefined,
    excluded: ["people/quota", "tasks", "presence", "visitors/keys", "speech", "door events", "commands"],
  };
}
