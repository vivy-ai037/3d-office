CREATE TABLE people_new (
  who TEXT PRIMARY KEY,
  quota INTEGER,
  working INTEGER,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO people_new (who, quota, working, updated_at)
  SELECT who, quota, working, updated_at FROM people;
--> statement-breakpoint
DROP TABLE people;
--> statement-breakpoint
ALTER TABLE people_new RENAME TO people;
