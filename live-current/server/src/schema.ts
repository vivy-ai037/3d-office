import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

// One row per office member: 'ceo' (高速ババア), 'coo' (Leo's Muse) and
// 'vivy' (GAME LEO's Muse, joined 2026-12-30).
// quota = free quota remaining %, written by the Muses at task start/end
// (there is no live quota API); null = never reported yet (Vivy starts
// unknown and the bar shows ？ — never invent a number).
// working: 1 working, 0 idle, null = follow the in-scene routine.
export const people = sqliteTable("people", {
  who: text("who").primaryKey(),
  quota: integer("quota"),
  working: integer("working"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  text: text("text").notNull(),
  status: text("status", { enum: ["todo", "doing", "done"] })
    .notNull()
    .default("todo"),
  sort: integer("sort").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Presence heartbeats: one row per open tab/client, pruned by age on read.
export const presence = sqliteTable("presence", {
  clientId: text("client_id").primaryKey(),
  role: text("role").notNull().default("訪客"),
  lastSeen: integer("last_seen", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Sims-like build mode layout: one row (id=1) holding the whole floor
// plan as JSON (rooms + furniture transforms). Saved from the editor,
// reloaded on next open so the office keeps the user's arrangement.
export const layout = sqliteTable("layout", {
  id: integer("id").primaryKey(),
  // JSON layout items; "[]" = the empty scene, "null" = built-in office
  // defaults (the client owns the default floor plan).
  data: text("data").notNull(),
  activeSceneId: integer("active_scene_id"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Named scenes: snapshots of a whole layout the user can switch between.
// Presets (is_preset=1) are 空場景 (empty ground, the default) and 辦公室
// (the preserved office layout); user scenes are saved from build mode.
// data null = built-in office defaults; "[]" = empty scene.
export const scenes = sqliteTable("scenes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  data: text("data"),
  isPreset: integer("is_preset").notNull().default(0),
  sort: integer("sort").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// COO command channel (legacy): kept so old rows/clients still read.
export const cooCommands = sqliteTable("coo_commands", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  command: text("command", {
    enum: ["desk", "meeting", "coffee", "ceo", "wave", "idle", "routine"],
  }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Character command channel for BOTH characters: a Muse (or the panel
// buttons) sends CEO or COO a command (desk/meeting/coffee/ceo/coo/
// use/wave/idle/routine). Each row is one command with a unique id +
// timestamp; open pages execute a new id once and never repeat it.
export const charCommands = sqliteTable("char_commands", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  who: text("who", { enum: ["ceo", "coo", "vivy"] }).notNull(),
  command: text("command", {
    enum: [
      "desk", "meeting", "coffee", "goto", "ceo", "coo", "vivy",
      "use", "wave", "idle", "routine",
    ],
  }).notNull(),
  // Target coordinates for command='goto' (metres on the floor plate,
  // x east / z south, origin at plate centre); null for other commands.
  x: real("x"),
  z: real("z"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Emoji reaction events (Leo PR #9): a Muse explicitly posts a real
// event (start/finish/wait/problem/rest/greet) for a character; open
// pages show it once (deduped by id, ignored after 15s). No random or
// canned emoji anywhere — speech stays on speech_bubbles.
export const emojiEvents = sqliteTable("emoji_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  who: text("who", { enum: ["ceo", "coo", "vivy"] }).notNull(),
  event: text("event", {
    enum: ["start", "finish", "wait", "problem", "rest", "greet"],
  }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Door-crossing evidence log: open pages append one row per real
// door interaction phase (stand at handle / doorReach peak / leaf
// peak angle / passed through / latched closed) with the actor's
// coordinates, doorReach, door id and leaf angle. Append-only from
// the page; getDoorLog reads the recent timeline and nothing here
// can change the scene, layout or characters.
export const doorEvents = sqliteTable("door_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actor: text("actor", { enum: ["ceo", "coo", "vivy"] }).notNull(),
  event: text("event", {
    enum: ["stand", "reach_peak", "door_peak", "pass", "closed"],
  }).notNull(),
  x: real("x").notNull(),
  z: real("z").notNull(),
  doorReach: real("door_reach").notNull(),
  doorId: text("door_id").notNull(),
  angleDeg: real("angle_deg").notNull(),
  // Page-side event instant (the crossing moment), kept beside the
  // server receipt time so batched flushes keep a true timeline.
  clientAt: integer("client_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Speech bubbles: the ONLY source of character dialogue. No canned
// lines in the scene — a Muse writes a line via the say action and
// open pages show it once, anchored to that character.
export const speechBubbles = sqliteTable("speech_bubbles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  who: text("who", { enum: ["ceo", "coo", "vivy"] }).notNull(),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
export const theme = sqliteTable("office_theme", {
  id: integer("id").primaryKey(),
  low: text("low").notNull(),
  mid: text("mid").notNull(),
  high: text("high").notNull(),
  accent: text("accent").notNull(),
});

export const visitors = sqliteTable("office_visitors", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  x: real("x").notNull(),
  z: real("z").notNull(),
  seen: integer("seen").notNull(),
});

// Persistent shared staff, deliberately independent of furniture layouts.
export const officeStaff = sqliteTable("office_staff", {
  id:text("id").primaryKey(),
  name:text("name").notNull(),
  department:text("department").notNull(),
  model:text("model",{enum:["female","male"]}).notNull(),
  mode:text("mode",{enum:["npc","bot","player"]}).notNull(),
  x:real("x").notNull(),
  z:real("z").notNull(),
  updatedAt:integer("updated_at").notNull(),
});
