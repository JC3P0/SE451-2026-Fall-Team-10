// SQLite session store for express-session (AGENTS.md §3: "an in-memory or SQLite store").
// Keeps logins across a server restart (KIT DEMO_PLAN.md §3 step 5: stop the server, start it
// again, refresh, the bookings are still there). DECISIONS.md D-107. Not a requirement.
import session from 'express-session';
import { randomBytes } from 'node:crypto';

const TTL_MS = 365 * 24 * 3600 * 1000; // long enough that Demo tools jumps (+30 days) do not log users out

export class SqliteSessionStore extends session.Store {
  /** @param {import('better-sqlite3').Database} db  @param {{now(): Date}} clock */
  constructor(db, clock) {
    super();
    this.db = db;
    this.clock = clock;
    db.exec(`CREATE TABLE IF NOT EXISTS sessions (
               sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expires_ms INTEGER NOT NULL)`);
  }

  get(sid, cb) {
    try {
      const row = this.db.prepare('SELECT sess, expires_ms FROM sessions WHERE sid = ?').get(sid);
      if (!row) return cb(null, null);
      if (row.expires_ms <= this.clock.now().getTime()) {
        this.db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
        return cb(null, null);
      }
      return cb(null, JSON.parse(row.sess));
    } catch (err) {
      return cb(err);
    }
  }

  set(sid, sess, cb = () => {}) {
    try {
      this.db.prepare(`INSERT INTO sessions (sid, sess, expires_ms) VALUES (?, ?, ?)
                       ON CONFLICT (sid) DO UPDATE SET sess = excluded.sess, expires_ms = excluded.expires_ms`)
        .run(sid, JSON.stringify(sess), this.clock.now().getTime() + TTL_MS);
      cb(null);
    } catch (err) {
      cb(err);
    }
  }

  touch(sid, sess, cb = () => {}) {
    this.set(sid, sess, cb);
  }

  destroy(sid, cb = () => {}) {
    try {
      this.db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
      cb(null);
    } catch (err) {
      cb(err);
    }
  }
}

/**
 * The cookie-signing secret: SESSION_SECRET if set, otherwise one random secret kept in the
 * database (table session_secret), so cookies stay valid after a restart.
 */
export function sessionSecret(db) {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  db.exec('CREATE TABLE IF NOT EXISTS session_secret (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL)');
  const row = db.prepare('SELECT value FROM session_secret WHERE id = 1').get();
  if (row) return row.value;
  const value = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO session_secret (id, value) VALUES (1, ?)').run(value);
  return value;
}
