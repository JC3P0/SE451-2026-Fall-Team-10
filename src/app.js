import express from 'express';
import session from 'express-session';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { systemClock } from './clock.js';
import { openDatabase } from './db/index.js';
import { runDailyJobs } from './jobs/daily.js';
import { authRoutes } from './routes/auth.js';
import { userRoutes } from './routes/users.js';
import { aircraftRoutes } from './routes/aircraft.js';
import { bookingRoutes } from './routes/bookings.js';
import { credentialRoutes } from './routes/credentials.js';
import { demoRoutes } from './routes/demo.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/**
 * Build the Aero Express application (AGENTS.md §5).
 *
 * @param {object}  [options]
 * @param {string}  [options.dbPath]     SQLite file, or ':memory:' for tests. Default data/aero.db
 * @param {{now(): Date}} [options.clock] Injected clock. All code reads time from clock.now().
 * @param {string}  [options.uploadDir]  Where uploaded files are stored. Default data/uploads
 * @returns {import('express').Express} The app. `app.locals` exposes { db, clock, uploadDir, runDailyJobs }.
 */
export function createApp({
  dbPath = `${ROOT}data/aero.db`,
  clock = systemClock,
  uploadDir = `${ROOT}data/uploads`,
} = {}) {
  const db = openDatabase(dbPath);
  mkdirSync(uploadDir, { recursive: true });

  const app = express();
  app.locals.db = db;
  app.locals.clock = clock;
  app.locals.uploadDir = uploadDir;
  app.locals.runDailyJobs = () => runDailyJobs({ db, clock });

  app.use(express.json({ limit: '1mb' }));
  app.use(
    session({
      name: 'aero.sid',
      secret: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: 'lax' },
    }),
  );

  const api = express.Router();
  api.use(authRoutes());
  api.use(userRoutes());
  api.use(aircraftRoutes());
  api.use(bookingRoutes());
  api.use(credentialRoutes());
  if (process.env.NODE_ENV !== 'production') api.use(demoRoutes());
  // Phase 1: any other /api path is also a stub. Phase 2 replaces this with
  // 401 (not logged in) / 404 (unknown route) JSON responses.
  api.use((req, res) => {
    res.status(501).json({ error: 'Not implemented yet. Planned for Phase 2.' });
  });
  app.use('/api', api);

  app.use(express.static(`${ROOT}public`));
  return app;
}
