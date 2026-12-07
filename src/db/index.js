import Database from 'better-sqlite3';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCHEMA_PATH = fileURLToPath(new URL('./schema.sql', import.meta.url));

/**
 * Open (and create if needed) the SQLite database and apply the schema.
 * @param {string} dbPath file path, or ':memory:' for tests
 */
export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  if (dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
    db.pragma('busy_timeout = 5000');
  }
  db.exec(readFileSync(SCHEMA_PATH, 'utf8'));
  // Phase 2 column added to an existing table (D-74): add it to databases created before it.
  const cols = db.prepare('PRAGMA table_info(bookings)').all().map((c) => c.name);
  if (!cols.includes('hourly_rate_cents')) db.exec('ALTER TABLE bookings ADD COLUMN hourly_rate_cents INTEGER');
  return db;
}
