CREATE TABLE IF NOT EXISTS venue (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  hero_title TEXT NOT NULL,
  intro TEXT NOT NULL,
  accepting INTEGER NOT NULL DEFAULT 1 CHECK(accepting IN (0, 1))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS menu (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  price INTEGER NOT NULL CHECK(price > 0),
  image TEXT NOT NULL DEFAULT '',
  vegetarian INTEGER NOT NULL DEFAULT 1 CHECK(vegetarian IN (0, 1)),
  popular INTEGER NOT NULL DEFAULT 0 CHECK(popular IN (0, 1)),
  available INTEGER NOT NULL DEFAULT 1 CHECK(available IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS dining_tables (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL COLLATE NOCASE UNIQUE,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0, 1))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  request_key TEXT NOT NULL UNIQUE,
  table_id TEXT NOT NULL REFERENCES dining_tables(id),
  table_label TEXT NOT NULL,
  items TEXT NOT NULL,
  note TEXT NOT NULL,
  total INTEGER NOT NULL CHECK(total > 0),
  status TEXT NOT NULL DEFAULT 'received' CHECK(status IN ('received','preparing','ready','served','cancelled')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS orders_date ON orders(created_at DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS orders_status_date ON orders(status, created_at DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS login_limits (
  scope TEXT PRIMARY KEY,
  window_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
