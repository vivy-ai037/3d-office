CREATE TABLE IF NOT EXISTS office_staff (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  department TEXT NOT NULL,
  model TEXT NOT NULL CHECK(model IN ('female','male')),
  mode TEXT NOT NULL CHECK(mode IN ('npc','bot','player')),
  x REAL NOT NULL,
  z REAL NOT NULL,
  updated_at INTEGER NOT NULL
);
