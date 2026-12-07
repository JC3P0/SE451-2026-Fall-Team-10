import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { HttpError, fail } from '../util/http.js';
import { findUserByEmail, findUserById, toUser } from '../services/users.js';

const BAD_LOGIN = 'Login failed: the email address or password is not correct. Check them and try again.';

// FR_01: log in with email and password. There is deliberately no sign-up route (FR_02).
export function authRoutes() {
  const r = Router();

  // FR_01
  r.post('/auth/login', async (req, res) => {
    const { db, runDailyJobs } = req.app.locals;
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      fail(400, 'Enter both your email address and your password.');
    }
    const row = findUserByEmail(db, email.trim());
    // Same 401 message for an unknown email and a wrong password (D-24).
    const ok = row ? await bcrypt.compare(password, row.password_hash) : false;
    if (!ok) fail(401, BAD_LOGIN);

    await new Promise((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve())));
    req.session.userId = row.id;

    // AGENTS.md §5: daily jobs run on every login. A failing job must not stop the login.
    try {
      runDailyJobs();
    } catch (err) {
      console.error('runDailyJobs failed during login:', err.message);
    }
    res.json({ user: toUser(row), message: `Welcome, ${row.name}. You are logged in as ${row.role}.` });
  });

  // FR_01
  r.post('/auth/logout', (req, res, next) => {
    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie('aero.sid');
      res.json({ message: 'You have been logged out.' });
    });
  });

  // FR_01
  r.get('/auth/me', (req, res) => {
    res.json({ user: toUser(req.user) });
  });

  return r;
}

/**
 * FR_01: every /api route except POST /api/auth/login needs a logged-in user (401 otherwise).
 * Loads the current user into req.user.
 */
export function requireLogin(req, res, next) {
  if (req.method === 'POST' && req.path === '/auth/login') return next();
  // Demo tools: the login page's demo-account list (not mounted in production).
  if (req.method === 'GET' && req.path === '/demo/accounts' && process.env.NODE_ENV !== 'production') return next();
  const id = req.session?.userId;
  const user = id ? findUserById(req.app.locals.db, id) : null;
  if (!user) return next(new HttpError(401, 'You are not logged in. Log in with your email address and password.'));
  req.user = user;
  next();
}
