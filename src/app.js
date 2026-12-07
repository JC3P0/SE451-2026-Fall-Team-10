import express from 'express';
import session from 'express-session';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { systemClock } from './clock.js';
import { openDatabase } from './db/index.js';
import { runDailyJobs } from './jobs/daily.js';
import { authRoutes, requireLogin } from './routes/auth.js';
import { userRoutes } from './routes/users.js';
import { aircraftRoutes } from './routes/aircraft.js';
import { bookingRoutes } from './routes/bookings.js';
import { credentialRoutes } from './routes/credentials.js';
import { demoRoutes } from './routes/demo.js';
import { errorHandler } from './util/http.js';
import { SqliteSessionStore, sessionSecret } from './session-store.js';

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
      // Sessions live in the SQLite database, so a restart does not log users out (D-107).
      store: new SqliteSessionStore(db, clock),
      secret: sessionSecret(db),
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: 'lax' },
    }),
  );

  const api = express.Router();
  api.use(requireLogin); // FR_01: 401 for every route except POST /api/auth/login
  api.use(authRoutes());
  api.use(userRoutes());
  api.use(aircraftRoutes());
  api.use(bookingRoutes());
  api.use(credentialRoutes());
  if (process.env.NODE_ENV !== 'production') api.use(demoRoutes());
  // Unknown /api routes: 404 (after the 401 check above).
  api.use((req, res) => {
    res.status(404).json({ error: `There is no API route ${req.method} ${req.originalUrl}.` });
  });
  api.use(errorHandler);
  app.use('/api', api);
  app.use(errorHandler); // e.g. malformed JSON bodies, which fail before routing

  app.use(express.static(`${ROOT}public`));
  return app;
}
