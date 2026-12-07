import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { fail, requireRole } from '../util/http.js';
import { localTimestamp, parseLocalDateTime } from '../util/time.js';
import { ROLES, findUserByEmail, findUserById, toUser } from '../services/users.js';
import { cfiBusy } from '../services/bookings.js';

const BCRYPT_COST = 10; // FR_02: passwords stored as bcrypt hashes (cost >= 10, D-61)
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const nonBlank = (v) => typeof v === 'string' && v.trim().length > 0;

// FR_02: only an Administrator creates accounts, each with exactly one of four roles.
export function userRoutes() {
  const r = Router();

  // FR_02
  r.get('/users', requireRole('Administrator'), (req, res) => {
    const rows = req.app.locals.db.prepare('SELECT * FROM users ORDER BY name, id').all();
    res.json({ users: rows.map(toUser) });
  });

  // FR_02
  r.post('/users', requireRole('Administrator'), (req, res) => {
    const { db, clock } = req.app.locals;
    const { name, email, password, role, cfiCertificateNumber } = req.body ?? {};
    if (!nonBlank(name)) fail(400, 'Account not created: a name is required.');
    if (!nonBlank(email) || !EMAIL_RE.test(email.trim())) fail(400, 'Account not created: a valid email address is required.');
    if (typeof password !== 'string' || password.length === 0) fail(400, 'Account not created: a password is required.');
    // FR_02: exactly one role, spelled exactly as one of the four roles (D-23).
    if (typeof role !== 'string' || !ROLES.includes(role)) {
      fail(400, `Account not created: the role must be exactly one of ${ROLES.join(', ')}.`);
    }
    if (cfiCertificateNumber !== undefined && cfiCertificateNumber !== null && typeof cfiCertificateNumber !== 'string') {
      fail(400, 'Account not created: the CFI certificate number must be text.');
    }
    if (findUserByEmail(db, email.trim())) fail(409, `Account not created: an account with ${email.trim()} already exists.`);

    const info = db
      .prepare(
        `INSERT INTO users (name, email, password_hash, role, cfi_certificate_number, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(name.trim(), email.trim(), bcrypt.hashSync(password, BCRYPT_COST), role,
        role === 'CFI' && nonBlank(cfiCertificateNumber) ? cfiCertificateNumber.trim() : null,
        localTimestamp(clock.now()));
    const user = toUser(findUserById(db, Number(info.lastInsertRowid)));
    res.status(201).json({ user, message: `Account created for ${user.name} (${user.role}).` });
  });

  // FR_12: CFIs and whether each is available for [start, end) (any logged-in user).
  r.get('/cfis', (req, res) => {
    const { db } = req.app.locals;
    const { start, end } = req.query;
    const ranged = start !== undefined || end !== undefined;
    if (ranged && (!parseLocalDateTime(start) || !parseLocalDateTime(end) || end <= start)) {
      fail(400, 'start and end must be date-times like 2027-02-02T10:00, with end after start.');
    }
    const cfis = db.prepare("SELECT id, name FROM users WHERE role = 'CFI' ORDER BY name, id").all();
    res.json({ cfis: cfis.map((c) => ({ id: c.id, name: c.name, available: ranged ? !cfiBusy(db, c.id, start, end) : true })) });
  });
  return r;
}
