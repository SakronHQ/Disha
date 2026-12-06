import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const globalForDb = globalThis as unknown as { __dishaDb?: DatabaseSync };

export function getDb(): DatabaseSync {
  if (globalForDb.__dishaDb) return globalForDb.__dishaDb;

  const dbPath = process.env.SQLITE_PATH || path.join(process.cwd(), "disha.db");
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS devices (
      device_id TEXT PRIMARY KEY,
      lat REAL,
      lng REAL,
      gps_valid INTEGER DEFAULT 0,
      speed_mps REAL DEFAULT 0,
      satellites INTEGER DEFAULT 0,
      ax REAL DEFAULT 0,
      ay REAL DEFAULT 0,
      az REAL DEFAULT 1,
      gx REAL DEFAULT 0,
      gy REAL DEFAULT 0,
      gz REAL DEFAULT 0,
      motion_state TEXT DEFAULT 'UNKNOWN',
      battery_pct INTEGER DEFAULT 0,
      sos_active INTEGER DEFAULT 0,
      admin_message TEXT DEFAULT '',
      admin_message_at_ms INTEGER DEFAULT 0,
      last_seen_ms INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      device_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      lat REAL,
      lng REAL,
      motion_state TEXT,
      triggered_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );
  `);

  // Migrate existing disha.db if created before admin_message columns
  for (const sql of [
    "ALTER TABLE devices ADD COLUMN admin_message TEXT DEFAULT ''",
    "ALTER TABLE devices ADD COLUMN admin_message_at_ms INTEGER DEFAULT 0",
  ]) {
    try {
      db.exec(sql);
    } catch {
      // column already exists
    }
  }

  globalForDb.__dishaDb = db;
  return db;
}
