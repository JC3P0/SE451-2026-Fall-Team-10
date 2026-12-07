import { Router } from 'express';
import { fail } from '../util/http.js';
import { localTimestamp } from '../util/time.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, seedDemoData, wipeData } from '../db/seed.js';

// Demo tools (KIT DEMO_PLAN.md §1). Development aid, not a spec requirement.
// Only mounted when NODE_ENV !== 'production' (src/app.js).

const JUMPS = { '+1h': 3600 * 1000, '+1d': 24 * 3600 * 1000, '+30d': 30 * 24 * 3600 * 1000 };

export const getDemoOffsetMs = (db) =>
  Number(db.prepare("SELECT value FROM settings WHERE key = 'demo_offset_ms'").get()?.value ?? 0) || 0;

function setDemoOffsetMs(db, ms) {
  db.prepare(`INSERT INTO settings (key, value) VALUES ('demo_offset_ms', ?)
              ON CONFLICT (key) DO UPDATE SET value = excluded.value`).run(String(ms));
}

function clockInfo(req) {
  const { db, clock } = req.app.locals;
  return { now: localTimestamp(clock.now()), offsetMs: getDemoOffsetMs(db), adjustable: clock.usesDemoOffset === true };
}

export function demoRoutes() {
  const r = Router();

  // Login page "Demo accounts" list (public: exempted from the login check in routes/auth.js).
  r.get('/demo/accounts', (req, res) => {
    res.json({ password: DEMO_PASSWORD, accounts: DEMO_ACCOUNTS });
  });

  // Simulated date: real time + demo offset.
  r.get('/demo/clock', (req, res) => res.json(clockInfo(req)));

  // Jump ahead (+1h, +1d, +30d) or reset to real time, then run the daily jobs (FR_10, FR_18, FR_20, FR_24).
  r.post('/demo/clock', (req, res) => {
    const { db, clock, runDailyJobs } = req.app.locals;
    if (clock.usesDemoOffset !== true) fail(409, 'This server uses a fixed clock, so the demo date cannot be changed.');
    const jump = req.body?.jump;
    if (jump === 'reset') setDemoOffsetMs(db, 0);
    else if (JUMPS[jump]) setDemoOffsetMs(db, getDemoOffsetMs(db) + JUMPS[jump]);
    else fail(400, 'jump must be one of +1h, +1d, +30d or reset.');
    const jobs = runDailyJobs();
    res.json({ ...clockInfo(req), jobs, message: `Simulated time is now ${localTimestamp(clock.now()).replace('T', ' ')}. Daily jobs ran: ${jobs.remindersSent} reminder(s), ${jobs.groundingNotices} grounding notice(s).` });
  });

  // FR_18, FR_20, FR_24
  r.post('/demo/run-daily-jobs', (req, res) => {
    const jobs = req.app.locals.runDailyJobs();
    res.json({ ...jobs, message: `Daily jobs ran: ${jobs.remindersSent} reminder(s), ${jobs.groundingNotices} grounding notice(s).` });
  });

  // FR_18, FR_23, FR_24: every email the app "sent" (the outbox table), newest first.
  r.get('/demo/outbox', (req, res) => {
    const emails = req.app.locals.db
      .prepare('SELECT * FROM outbox ORDER BY created_at DESC, id DESC')
      .all()
      .map((m) => ({ id: m.id, toUserId: m.to_user_id, to: m.to_email, subject: m.subject, body: m.body, requirement: m.requirement, createdAt: m.created_at }));
    res.json({ emails });
  });

  // Reset demo data: same as `npm run seed`, on the running server. Logs the caller out,
  // because user ids are recreated.
  r.post('/demo/reset', (req, res, next) => {
    const { db, clock, uploadDir, runDailyJobs } = req.app.locals;
    wipeData(db, uploadDir); // also clears the demo offset, so the clock is real time again
    const counts = seedDemoData(db, { now: clock.now(), uploadDir });
    runDailyJobs();
    req.session.destroy((err) => {
      if (err) return next(err);
      res.json({ ...counts, message: 'Demo data was reset. Log in again with a demo account.' });
    });
  });

  return r;
}
