import { existsSync } from 'node:fs';
import { createApp } from './app.js';
import { createOffsetClock } from './clock.js';
import { DEFAULT_DB_PATH, DEFAULT_UPLOAD_DIR, seedDemoData } from './db/seed.js';
import { getDemoOffsetMs } from './routes/demo.js';

// Entry point for `npm start` (AGENTS.md §4, §5).
// AERO_DB_PATH / AERO_UPLOAD_DIR let the Playwright browser tests run the app on a temporary
// seeded database (tests/e2e/start-server.js, DECISIONS.md D-90). Defaults: data/aero.db, data/uploads.
const dbPath = process.env.AERO_DB_PATH || DEFAULT_DB_PATH;
const uploadDir = process.env.AERO_UPLOAD_DIR || DEFAULT_UPLOAD_DIR;
const port = Number(process.env.PORT) || 3000;
const demo = process.env.NODE_ENV !== 'production';

const isNew = !existsSync(dbPath);

// Real time plus the demo offset stored in the database (DEMO_PLAN.md §1). In production the
// offset is ignored. The offset is read on every clock.now(), once the database is open.
let db = null;
const clock = createOffsetClock(() => (demo && db ? getDemoOffsetMs(db) : 0));
if (!demo) clock.usesDemoOffset = false;

const app = createApp({ dbPath, clock, uploadDir });
db = app.locals.db;

// Create and seed the database when it does not exist yet (or has no users).
if (isNew || db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0) {
  const counts = seedDemoData(db, { now: clock.now(), uploadDir });
  console.log(`Created and seeded ${dbPath}: ${counts.users} users, ${counts.aircraft} aircraft, ${counts.bookings} bookings.`);
}

// AGENTS.md §5: daily jobs run on startup (and on every login, and from Demo tools).
const jobs = app.locals.runDailyJobs();
console.log(`Daily jobs: ${jobs.remindersSent} reminder(s), ${jobs.groundingNotices} grounding notice(s).`);

app.listen(port, () => {
  console.log(`Aero listening on http://localhost:${port}`);
});
