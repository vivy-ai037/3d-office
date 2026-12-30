CREATE TABLE door_events (
  id integer PRIMARY KEY AUTOINCREMENT,
  actor text NOT NULL,
  event text NOT NULL,
  x real NOT NULL,
  z real NOT NULL,
  door_reach real NOT NULL,
  door_id text NOT NULL,
  angle_deg real NOT NULL,
  client_at integer NOT NULL,
  created_at integer NOT NULL
);
