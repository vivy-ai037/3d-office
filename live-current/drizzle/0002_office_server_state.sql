DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE people (
  who TEXT PRIMARY KEY,
  quota INTEGER NOT NULL,
  working INTEGER,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo',
  sort INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE presence (
  client_id TEXT PRIMARY KEY,
  role TEXT NOT NULL DEFAULT '訪客',
  last_seen INTEGER NOT NULL
);
