// Test fixtures (TEST_PLAN.md: "Fixtures should build their own users, aircraft, and
// credentials so tests do not depend on the demo seed").
//
// Fixtures write rows straight into the database through app.locals.db using the schema in
// src/db/schema.sql, so they work before the API is implemented. Everything under test is
// then exercised through the HTTP API.

import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { expect } from 'vitest';

import { createApp } from '../../src/app.js';
import { createFakeClock } from './fakeClock.js';
import { dateFromNow, localTimestamp } from './time.js';

export const PASSWORD = 'password123';
// Low bcrypt cost keeps fixtures fast. The app itself must use a normal cost (>= 10).
const FIXTURE_HASH = bcrypt.hashSync(PASSWORD, 4);

export const ROLES = Object.freeze({
  RENTER: 'Renter Pilot',
  CFI: 'CFI',
  MECHANIC: 'Mechanic',
  ADMIN: 'Administrator',
});

let seq = 0;
const next = () => ++seq;

/**
 * A fresh app with its own in-memory database, fake clock and temporary upload folder.
 * @param {{ now?: Date, dbPath?: string }} [opts]
 */
export function makeApp(opts = {}) {
  const clock = createFakeClock(opts.now);
  const uploadDir = mkdtempSync(join(tmpdir(), 'aero-test-uploads-'));
  const app = createApp({ dbPath: opts.dbPath ?? ':memory:', clock, uploadDir });
  return { app, db: app.locals.db, clock, uploadDir };
}

const stamp = (clock) => localTimestamp(clock.now());

// ---------------------------------------------------------------- users

/**
 * Insert a user. Returns { id, name, email, role, password }.
 */
export function createUser(db, clock, { role, name, email, password, cfiCertificateNumber } = {}) {
  const n = next();
  const user = {
    name: name ?? `${role} ${n}`,
    email: email ?? `user${n}@aero.test`,
    role,
    password: password ?? PASSWORD,
  };
  const hash = password ? bcrypt.hashSync(password, 4) : FIXTURE_HASH;
  const info = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, cfi_certificate_number, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(user.name, user.email, hash, role, cfiCertificateNumber ?? null, stamp(clock));
  return { id: Number(info.lastInsertRowid), ...user };
}

export const createAdmin = (db, clock, o = {}) => createUser(db, clock, { ...o, role: ROLES.ADMIN });
export const createMechanic = (db, clock, o = {}) => createUser(db, clock, { ...o, role: ROLES.MECHANIC });
export const createCfi = (db, clock, o = {}) =>
  createUser(db, clock, { cfiCertificateNumber: `${1000000 + next()}CFI`, ...o, role: ROLES.CFI });

/** Set (or with null, remove) a currency item: 'medical' | 'flight_review' | 'landings_90_day'. */
export function setCurrency(db, clock, userId, item, expiresOn) {
  db.prepare('DELETE FROM currency_items WHERE user_id = ? AND item = ?').run(userId, item);
  if (expiresOn) {
    db.prepare(
      'INSERT INTO currency_items (user_id, item, expires_on, updated_at) VALUES (?, ?, ?, ?)',
    ).run(userId, item, expiresOn, stamp(clock));
  }
}

/** Insert an endorsement: type 'complex' | 'high_performance' | 'tailwheel'. Returns its id. */
export function addEndorsement(db, clock, userId, type, status = 'Approved') {
  const approved = status === 'Approved';
  const info = db
    .prepare(
      `INSERT INTO endorsements (user_id, type, status, cfi_certificate_number, reviewed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(userId, type, status, approved ? '1234567CFI' : null, approved ? stamp(clock) : null, stamp(clock));
  return Number(info.lastInsertRowid);
}

/**
 * A Renter Pilot who is current by default (medical, flight review and 90-day landings all
 * expire a year from now) with the given APPROVED endorsements.
 *
 * @param {object} [o]
 * @param {string[]} [o.endorsements]         approved endorsement types
 * @param {string[]} [o.pendingEndorsements]  pending endorsement types
 * @param {string|null} [o.medical]           expiration 'YYYY-MM-DD', or null for "not on file"
 * @param {string|null} [o.flightReview]
 * @param {string|null} [o.landings]
 */
export function createRenter(db, clock, o = {}) {
  const user = createUser(db, clock, { ...o, role: o.role ?? ROLES.RENTER });
  const inAYear = dateFromNow(clock, 365);
  setCurrency(db, clock, user.id, 'medical', o.medical === undefined ? inAYear : o.medical);
  setCurrency(db, clock, user.id, 'flight_review', o.flightReview === undefined ? inAYear : o.flightReview);
  setCurrency(db, clock, user.id, 'landings_90_day', o.landings === undefined ? inAYear : o.landings);
  for (const t of o.endorsements ?? []) addEndorsement(db, clock, user.id, t, 'Approved');
  for (const t of o.pendingEndorsements ?? []) addEndorsement(db, clock, user.id, t, 'Pending');
  return user;
}

// ---------------------------------------------------------------- aircraft

/**
 * Insert an airworthy aircraft. Override any column with camelCase options.
 * Returns the options used plus { id }.
 */
export function createAircraft(db, clock, o = {}) {
  const n = next();
  const a = {
    tailNumber: o.tailNumber ?? `N${String(10000 + n)}`,
    makeModel: o.makeModel ?? 'Cessna 172S',
    hourlyRate: o.hourlyRate ?? 150,
    seats: o.seats ?? 4,
    usefulLoadLb: o.usefulLoadLb ?? 878,
    usableFuelGal: o.usableFuelGal ?? 53,
    cruiseKtas: o.cruiseKtas ?? 124,
    avionics: o.avionics ?? 'Garmin G1000, IFR',
    requiredEndorsements: o.requiredEndorsements ?? [],
    currentHobbs: o.currentHobbs ?? 1000.0,
    last100HourHobbs: o.last100HourHobbs ?? 950.0,
    annualDue: o.annualDue ?? dateFromNow(clock, 300),
    eltDue: o.eltDue ?? dateFromNow(clock, 200),
    transponderDue: o.transponderDue ?? dateFromNow(clock, 250),
    pitotStaticDue: o.pitotStaticDue ?? dateFromNow(clock, 260),
    grounded: o.grounded ?? false,
  };
  const req = new Set(a.requiredEndorsements);
  const info = db
    .prepare(
      `INSERT INTO aircraft (tail_number, make_model, hourly_rate_cents, seats, useful_load_lb,
         usable_fuel_gal, cruise_ktas, avionics, requires_complex, requires_high_performance,
         requires_tailwheel, current_hobbs, last_100hr_hobbs, annual_due, elt_due, transponder_due,
         pitot_static_due, grounded, grounded_reason, grounded_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      a.tailNumber, a.makeModel, Math.round(a.hourlyRate * 100), a.seats, a.usefulLoadLb,
      a.usableFuelGal, a.cruiseKtas, a.avionics,
      req.has('complex') ? 1 : 0, req.has('high_performance') ? 1 : 0, req.has('tailwheel') ? 1 : 0,
      a.currentHobbs, a.last100HourHobbs, a.annualDue, a.eltDue, a.transponderDue, a.pitotStaticDue,
      a.grounded ? 1 : 0, a.grounded ? 'Grounded by fixture' : null, a.grounded ? stamp(clock) : null,
      stamp(clock),
    );
  return { id: Number(info.lastInsertRowid), ...a };
}

/** Insert a booking row directly (e.g. a past booking). Returns its id. */
export function insertBooking(db, clock, { aircraftId, pilotId, cfiId = null, start, end, status = 'confirmed', requestedAt }) {
  const info = db
    .prepare(
      `INSERT INTO bookings (aircraft_id, pilot_id, cfi_id, start_time, end_time, status, requested_at, confirmed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(aircraftId, pilotId, cfiId, start, end, status, requestedAt ?? stamp(clock),
      status === 'confirmed' ? stamp(clock) : null);
  return Number(info.lastInsertRowid);
}

/** Insert a maintenance block directly. Returns its id. */
export function insertMaintenanceBlock(db, clock, { aircraftId, start, end, reason = 'Scheduled maintenance' }) {
  const info = db
    .prepare(
      'INSERT INTO maintenance_blocks (aircraft_id, start_time, end_time, reason, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(aircraftId, start, end, reason, stamp(clock));
  return Number(info.lastInsertRowid);
}

/** Store a small PNG as a scanned logbook page for an aircraft (FR_06). Returns its id. */
export function insertLogbookPage(db, clock, uploadDir, aircraftId) {
  const stored = `logbook-${aircraftId}-${next()}.png`;
  writeFileSync(join(uploadDir, stored), pngBuffer());
  const info = db
    .prepare(
      `INSERT INTO logbook_pages (aircraft_id, original_name, stored_name, mime_type, size_bytes, uploaded_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(aircraftId, 'engine-log-p1.png', stored, 'image/png', pngBuffer().length, stamp(clock));
  return Number(info.lastInsertRowid);
}

// ---------------------------------------------------------------- queries used in assertions

export const bookingsFor = (db, aircraftId, status) =>
  db
    .prepare(
      `SELECT * FROM bookings WHERE aircraft_id = ? ${status ? 'AND status = ?' : ''} ORDER BY id`,
    )
    .all(...(status ? [aircraftId, status] : [aircraftId]));

export const bookingRow = (db, id) => db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);

export const outbox = (db, requirement) =>
  db
    .prepare(`SELECT * FROM outbox ${requirement ? 'WHERE requirement = ?' : ''} ORDER BY id`)
    .all(...(requirement ? [requirement] : []));

export const userCount = (db) => db.prepare('SELECT COUNT(*) AS n FROM users').get().n;

/** Number of pairs of overlapping confirmed bookings on the same aircraft (QR_02). */
export function overlappingConfirmedPairs(db) {
  return db
    .prepare(
      `SELECT COUNT(*) AS n FROM bookings a JOIN bookings b
         ON a.aircraft_id = b.aircraft_id AND a.id < b.id
        AND a.status IN ('confirmed', 'closed') AND b.status IN ('confirmed', 'closed')
        AND a.start_time < b.end_time AND b.start_time < a.end_time`,
    )
    .get().n;
}

// ---------------------------------------------------------------- HTTP helpers

/**
 * Log in through the API and return a supertest agent that keeps the session cookie.
 * Never throws (so fixtures do not crash while the API is a stub); the login response is
 * available as agent.loginResponse.
 */
export async function loginAs(app, user, password = user.password ?? PASSWORD) {
  const agent = request.agent(app);
  agent.loginResponse = await agent.post('/api/auth/login').send({ email: user.email, password });
  return agent;
}

/** POST /api/bookings */
export const book = (agent, body) => agent.post('/api/bookings').send(body);

/**
 * Assert that a booking request was BLOCKED by an eligibility/airworthiness rule (FR_16, FR_17,
 * FR_19, FR_20, QR_01): HTTP 422 with what/why/regulation/next step.
 * @param {RegExp} [regulation] e.g. /^14 CFR 61\.31/
 * @param {string} [code] expected reason code
 */
export function expectBlocked(res, { regulation, code } = {}) {
  expect(res.status, JSON.stringify(res.body)).toBe(422);
  expect(res.body.blocked).toBe(true);
  expect(typeof res.body.error).toBe('string');
  expect(res.body.error.length).toBeGreaterThan(0);
  expect(typeof res.body.nextStep).toBe('string');
  expect(res.body.nextStep.length).toBeGreaterThan(0);
  expect(Array.isArray(res.body.reasons)).toBe(true);
  expect(res.body.reasons.length).toBeGreaterThan(0);
  for (const r of res.body.reasons) {
    expect(typeof r.code).toBe('string');
    expect(typeof r.message).toBe('string');
    expect(r.message.length).toBeGreaterThan(0);
  }
  if (regulation) {
    expect(res.body.reasons.some((r) => regulation.test(r.regulation ?? ''))).toBe(true);
  }
  if (code) {
    expect(res.body.reasons.map((r) => r.code)).toContain(code);
  }
  expect(res.body.booking).toBeUndefined();
}

/** Assert a slot conflict (FR_09, FR_10): HTTP 409, not confirmed. */
export function expectConflict(res, { code, standbyOffered } = {}) {
  expect(res.status, JSON.stringify(res.body)).toBe(409);
  expect(res.body.blocked).toBe(true);
  expect(typeof res.body.error).toBe('string');
  expect(Array.isArray(res.body.reasons)).toBe(true);
  if (code) expect(res.body.reasons.map((r) => r.code)).toContain(code);
  if (standbyOffered !== undefined) expect(res.body.standbyOffered).toBe(standbyOffered);
}

// ---------------------------------------------------------------- sample files

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const pngBuffer = () => Buffer.concat([PNG_SIG, Buffer.alloc(64, 1)]);
export const jpgBuffer = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 2), Buffer.from([0xff, 0xd9])]);
export const pdfBuffer = () => Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n');
export const exeBuffer = () => Buffer.concat([Buffer.from('MZ'), Buffer.alloc(64, 0)]);
export const docxBuffer = () => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(64, 0)]);

/** A PDF of exactly `bytes` bytes. */
export function pdfOfSize(bytes) {
  const head = pdfBuffer();
  return Buffer.concat([head, Buffer.alloc(bytes - head.length, 0x20)]);
}

export const TEN_MB = 10 * 1024 * 1024;
