// Bookings: create, conflicts, serialization. FR_08, FR_09, FR_10, FR_12, FR_16, FR_17, QR_01, QR_02.
import { HttpError, fail, toId } from '../util/http.js';
import { localTimestamp, parseLocalDateTime } from '../util/time.js';
import { airworthiness, findAircraft, hobbs } from './aircraft.js';

const HOLD_MINUTES = 5; // FR_10
import { blockedBody, checkEligibility } from './eligibility.js';
import { syncAutoGrounding } from './notify.js';

const BOOKING_SELECT = `
  SELECT b.*, a.tail_number, p.name AS pilot_name, c.name AS cfi_name
    FROM bookings b
    JOIN aircraft a ON a.id = b.aircraft_id
    JOIN users p ON p.id = b.pilot_id
    LEFT JOIN users c ON c.id = b.cfi_id`;

/** Booking object (docs/API.md). `viewerId` adds myRole ('pilot' | 'cfi'). */
export function toBooking(row, viewerId) {
  const closed = row.status === 'closed';
  const out = {
    id: row.id,
    aircraftId: row.aircraft_id,
    tailNumber: row.tail_number,
    pilotId: row.pilot_id,
    pilotName: row.pilot_name,
    cfiId: row.cfi_id,
    cfiName: row.cfi_name ?? null,
    start: row.start_time,
    end: row.end_time,
    status: row.status,
    requestedAt: row.requested_at,
    startHobbs: row.start_hobbs,
    endHobbs: row.end_hobbs,
    hobbsHours: closed ? hobbs(row.end_hobbs - row.start_hobbs) : null,
    hourlyRate: closed && row.hourly_rate_cents != null ? row.hourly_rate_cents / 100 : null,
    charge: row.charge_cents != null ? row.charge_cents / 100 : null,
  };
  if (viewerId !== undefined) out.myRole = row.pilot_id === viewerId ? 'pilot' : row.cfi_id === viewerId ? 'cfi' : null;
  return out;
}

export function getBookingRow(db, id) {
  return db.prepare(`${BOOKING_SELECT} WHERE b.id = ?`).get(id);
}

export function listBookings(db, where, params) {
  return db.prepare(`${BOOKING_SELECT} WHERE ${where} ORDER BY b.start_time, b.id`).all(...params);
}

/** Format 'YYYY-MM-DDTHH:MM' for messages: '2027-02-02 10:00'. */
const show = (dt) => dt.replace('T', ' ');

/**
 * FR_08 / FR_10: parse and validate a [start, end) slot. 30-minute steps, end after start,
 * start not in the past (D-31). Throws 400.
 */
export function parseSlot(body, now, what = 'Booking') {
  const startD = parseLocalDateTime(body?.start);
  const endD = parseLocalDateTime(body?.end);
  if (!startD || !endD) fail(400, `${what} not saved: start and end must be date-times like 2027-02-02T10:00.`);
  if (startD.getMinutes() % 30 !== 0 || endD.getMinutes() % 30 !== 0) {
    fail(400, `${what} not saved: times must be on the hour or half hour (30-minute steps).`);
  }
  if (endD <= startD) fail(400, `${what} not saved: the end time must be after the start time.`);
  if (startD < now) fail(400, `${what} not saved: the start time is in the past.`);
  return { start: body.start, end: body.end };
}

/** Aircraft id from the body (400 if missing/invalid) and the aircraft row (404 if unknown/removed). */
export function aircraftFromBody(db, body, what = 'Booking') {
  const id = toId(body?.aircraftId);
  if (!id) fail(400, `${what} not saved: choose an aircraft (aircraftId).`);
  const plane = findAircraft(db, id);
  if (!plane) fail(404, 'That aircraft does not exist or has been removed from the fleet.');
  return plane;
}

/**
 * FR_09, FR_10, QR_02: everything that blocks [start, end) on an aircraft for `userId`:
 * confirmed (or closed) bookings, maintenance blocks, and OTHER users' active holds.
 */
export function slotConflicts(db, { plane, start, end, userId, nowTs, excludeBookingId = 0 }) {
  const tail = plane.tail_number;
  const reasons = [];
  for (const b of db
    .prepare(`SELECT start_time, end_time FROM maintenance_blocks
               WHERE aircraft_id = ? AND start_time < ? AND end_time > ? ORDER BY start_time`)
    .all(plane.id, end, start)) {
    reasons.push({ code: 'MAINTENANCE_BLOCK', item: null, regulation: null,
      message: `${tail} has a maintenance block from ${show(b.start_time)} to ${show(b.end_time)}.` });
  }
  for (const h of db
    .prepare(`SELECT expires_at FROM holds
               WHERE aircraft_id = ? AND user_id <> ? AND released_at IS NULL AND expires_at >= ?
                 AND start_time < ? AND end_time > ?`)
    .all(plane.id, userId, nowTs, end, start)) {
    reasons.push({ code: 'HOLD', item: null, regulation: null,
      message: `${tail} is being held by another renter for this time until ${h.expires_at.slice(11)}.` });
  }
  for (const b of db
    .prepare(`SELECT start_time, end_time FROM bookings
               WHERE aircraft_id = ? AND status IN ('confirmed', 'closed') AND id <> ?
                 AND start_time < ? AND end_time > ? ORDER BY start_time`)
    .all(plane.id, excludeBookingId, end, start)) {
    reasons.push({ code: 'OVERLAP', item: null, regulation: null,
      message: `${tail} is already booked from ${show(b.start_time)} to ${show(b.end_time)}.` });
  }
  return reasons;
}

/** FR_12: a CFI is busy when they are the CFI or pilot of an overlapping confirmed booking (D-09). */
export function cfiBusy(db, cfiId, start, end, excludeBookingId = 0) {
  return !!db
    .prepare(`SELECT 1 FROM bookings WHERE status = 'confirmed' AND id <> ? AND (cfi_id = ? OR pilot_id = ?)
                AND start_time < ? AND end_time > ? LIMIT 1`)
    .get(excludeBookingId, cfiId, cfiId, end, start);
}

/** FR_12: the user with this id must be a CFI (400 otherwise). */
export function requireCfiUser(db, cfiId) {
  const id = toId(cfiId);
  const cfi = id && db.prepare("SELECT id, name FROM users WHERE id = ? AND role = 'CFI'").get(id);
  if (!cfi) fail(400, 'The selected instructor is not a CFI. Choose a CFI from the list.');
  return cfi;
}

/** FR_12: the CFI_UNAVAILABLE reason (409). */
export function cfiUnavailableReasons(cfi, start, end) {
  return [{ code: 'CFI_UNAVAILABLE', item: null, regulation: null,
    message: `${cfi.name} is not available from ${show(start)} to ${show(end)} (already booked).` }];
}

/** Throw a blocked response (FR_17 body) with the given status. */
export function throwBlocked(status, tail, reasons, opts) {
  const body = blockedBody(tail, reasons, opts);
  const { error, ...extra } = body;
  throw new HttpError(status, error, extra);
}

/**
 * POST /api/bookings. Check order (docs/API.md): input (400) → aircraft (404) →
 * eligibility/airworthiness (422, all reasons) → CFI (409) → slot conflicts (409).
 * The checks and the insert run in ONE `BEGIN IMMEDIATE` transaction, so two requests can never
 * both confirm an overlapping slot (QR_02, AGENTS.md §5).
 */
/** Active hold object (docs/API.md). */
export function toHold(h) {
  return { id: h.id, aircraftId: h.aircraft_id, start: h.start_time, end: h.end_time, expiresAt: h.expires_at };
}

/**
 * FR_10: hold a slot for 5 minutes while the renter finishes booking (D-33). No pilot
 * eligibility check here (the booking does that), but a grounded aircraft cannot be held.
 * A new hold releases the user's previous holds. Check and insert are one transaction (QR_02).
 */
export function createHold(db, clock, user, body) {
  const now = clock.now();
  const { start, end } = parseSlot(body, now, 'Hold');
  aircraftFromBody(db, body, 'Hold');
  const id = db.transaction(() => {
    const nowTs = localTimestamp(now);
    const plane = findAircraft(db, toId(body.aircraftId));
    const air = airworthiness(plane, now);
    if (air.reasons.length) {
      throwBlocked(422, plane.tail_number, air.reasons.map((r) => ({ code: r.code, item: r.cause, message: r.message, regulation: r.regulation })), { what: 'Hold' });
    }
    const conflicts = slotConflicts(db, { plane, start, end, userId: user.id, nowTs });
    if (conflicts.length) {
      throwBlocked(409, plane.tail_number, conflicts, { what: 'Hold', standbyOffered: conflicts.every((c) => c.code === 'OVERLAP') });
    }
    db.prepare('UPDATE holds SET released_at = ? WHERE user_id = ? AND released_at IS NULL').run(nowTs, user.id);
    const expires = new Date(now.getTime() + HOLD_MINUTES * 60 * 1000);
    return Number(db
      .prepare('INSERT INTO holds (aircraft_id, user_id, start_time, end_time, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(plane.id, user.id, start, end, nowTs, localTimestamp(expires)).lastInsertRowid);
  }).immediate();
  const hold = toHold(db.prepare('SELECT * FROM holds WHERE id = ?').get(id));
  return { hold, message: `Slot held for you until ${hold.expiresAt.slice(11)}. Confirm the booking within 5 minutes.` };
}

/**
 * FR_09, FR_11: cancel a booking or standby request that has not started. When a confirmed
 * booking is cancelled, overlapping standby requests are promoted in the order requested; each
 * is re-checked (eligibility, airworthiness, confirmed bookings, maintenance blocks, CFI) and
 * skipped if it fails (D-32). Everything runs in one transaction (QR_02).
 */
export function cancelBooking(db, clock, user, bookingId) {
  const now = clock.now();
  const promotedIds = db.transaction(() => {
    const nowTs = localTimestamp(now);
    const b = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
    if (!b) fail(404, 'That booking does not exist.');
    if (b.pilot_id !== user.id) fail(403, 'You can only cancel your own bookings.');
    if (!['confirmed', 'standby'].includes(b.status)) fail(400, `This booking cannot be cancelled because it is ${b.status}.`);
    if (!(now < parseLocalDateTime(b.start_time))) fail(400, 'This booking has already started, so it can no longer be cancelled.');
    db.prepare("UPDATE bookings SET status = 'cancelled', cancelled_at = ? WHERE id = ?").run(nowTs, b.id);
    if (b.status !== 'confirmed') return [];

    const promoted = [];
    const candidates = db
      .prepare(`SELECT * FROM bookings WHERE aircraft_id = ? AND status = 'standby' AND start_time < ? AND end_time > ?
                ORDER BY requested_at, id`)
      .all(b.aircraft_id, b.end_time, b.start_time);
    for (const s of candidates) {
      if (parseLocalDateTime(s.start_time) < now) continue; // already started
      const plane = findAircraft(db, s.aircraft_id);
      if (!plane) continue;
      if (!checkEligibility(db, { pilotId: s.pilot_id, plane, start: s.start_time, end: s.end_time, now }).eligible) continue;
      const blocking = slotConflicts(db, { plane, start: s.start_time, end: s.end_time, userId: s.pilot_id, nowTs, excludeBookingId: s.id })
        .filter((c) => c.code !== 'HOLD');
      if (blocking.length) continue;
      if (s.cfi_id && cfiBusy(db, s.cfi_id, s.start_time, s.end_time, s.id)) continue;
      db.prepare("UPDATE bookings SET status = 'confirmed', confirmed_at = ? WHERE id = ?").run(nowTs, s.id);
      promoted.push(s.id);
    }
    return promoted;
  }).immediate();
  const booking = toBooking(getBookingRow(db, bookingId), user.id);
  const promoted = promotedIds.map((id) => toBooking(getBookingRow(db, id)));
  return { booking, promoted, message: `Booking for ${booking.tailNumber} on ${show(booking.start)} was cancelled.` };
}

/** FR_12: add a CFI who is available for the whole booking to the renter's own booking. */
export function addCfi(db, clock, user, bookingId, cfiIdRaw) {
  const now = clock.now();
  db.transaction(() => {
    const b = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
    if (!b) fail(404, 'That booking does not exist.');
    if (b.pilot_id !== user.id) fail(403, 'You can only add a CFI to your own bookings.');
    if (!['confirmed', 'standby'].includes(b.status) || !(now < parseLocalDateTime(b.end_time))) {
      fail(400, `A CFI can only be added to a future booking (this one is ${b.status}).`);
    }
    const cfi = requireCfiUser(db, cfiIdRaw);
    if (cfiBusy(db, cfi.id, b.start_time, b.end_time, b.id)) {
      throwBlocked(409, findAircraft(db, b.aircraft_id)?.tail_number ?? '', cfiUnavailableReasons(cfi, b.start_time, b.end_time), { what: 'Adding the CFI', standbyOffered: false });
    }
    db.prepare('UPDATE bookings SET cfi_id = ? WHERE id = ?').run(cfi.id, b.id);
  }).immediate();
  const booking = toBooking(getBookingRow(db, bookingId), user.id);
  return { booking, message: `${booking.cfiName} was added as CFI to your ${booking.tailNumber} booking.` };
}

/** FR_21: a Hobbs reading from JSON or a form field; NaN when blank or not a number (D-83). */
const hobbsInput = (raw) => (typeof raw === 'number' ? raw
  : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN);
const given = (raw) => raw !== undefined && raw !== null && !(typeof raw === 'string' && raw.trim() === '');

/**
 * FR_21: close a started booking with the ending Hobbs (a Hobbs meter never counts down, DP8).
 * FR_26: charge = (ending − starting Hobbs) × the hourly rate at closing, rounded to cents (D-57).
 * Bug B-1 / D-111: flights on one aircraft may be closed out of order. The renter may also enter
 * the starting Hobbs; it is REQUIRED when an earlier flight on the aircraft is still open or a
 * later flight is already closed (then the aircraft's current Hobbs is not this flight's start).
 * Otherwise the starting Hobbs is the aircraft's current Hobbs, as before. The readings must fit
 * between the neighbouring closed flights; the aircraft's current Hobbs becomes the highest reading.
 * FR_20, FR_24: if this reaches the 100-hour limit the aircraft is grounded at once and renters
 * with future bookings are notified (once).
 */
export function closeBooking(db, clock, user, bookingId, endingRaw, startingRaw) {
  const now = clock.now();
  const result = db.transaction(() => {
    const nowTs = localTimestamp(now);
    const b = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
    if (!b) fail(404, 'That booking does not exist.');
    if (b.pilot_id !== user.id) fail(403, 'Only the pilot of this booking can close it.');
    if (b.status !== 'confirmed') fail(400, `This booking cannot be closed because it is ${b.status}.`);
    if (now < parseLocalDateTime(b.start_time)) fail(400, 'This booking has not started yet, so it cannot be closed.');
    const plane = db.prepare('SELECT * FROM aircraft WHERE id = ?').get(b.aircraft_id);
    const current = plane.current_hobbs;
    const ending = hobbsInput(endingRaw);
    if (!Number.isFinite(ending) || ending < 0) {
      fail(400, `Booking not closed: enter the ending Hobbs time as a number (current Hobbs is ${current.toFixed(1)}).`);
    }
    const endHobbs = hobbs(ending);

    // D-111: the closed flights just before and just after this one, and earlier flights still open.
    const prev = db.prepare(`SELECT end_hobbs FROM bookings WHERE aircraft_id = ? AND status = 'closed' AND id <> ?
                               AND start_time < ? ORDER BY start_time DESC, id DESC LIMIT 1`).get(plane.id, b.id, b.start_time);
    const next = db.prepare(`SELECT start_hobbs FROM bookings WHERE aircraft_id = ? AND status = 'closed' AND id <> ?
                               AND start_time > ? ORDER BY start_time, id LIMIT 1`).get(plane.id, b.id, b.start_time);
    const earlierOpen = db.prepare(`SELECT 1 FROM bookings WHERE aircraft_id = ? AND status = 'confirmed' AND id <> ?
                                      AND start_time < ? LIMIT 1`).get(plane.id, b.id, b.start_time);

    let startHobbs;
    if (given(startingRaw)) {
      const starting = hobbsInput(startingRaw);
      if (!Number.isFinite(starting) || starting < 0) fail(400, 'Booking not closed: enter the starting Hobbs time as a number.');
      startHobbs = hobbs(starting);
    } else if (next || earlierOpen) {
      fail(400, `Booking not closed: ${next ? 'a later flight on this aircraft has already been closed' : 'an earlier flight on this aircraft has not been closed yet'}, so the aircraft's current Hobbs (${current.toFixed(1)}) may not be where your flight started. Enter the starting Hobbs as well as the ending Hobbs from your flight.`);
    } else {
      startHobbs = current;
    }

    if (!next && endHobbs < current) {
      fail(400, `Booking not closed: the ending Hobbs (${ending}) cannot be less than the aircraft's current Hobbs ${current.toFixed(1)} (a Hobbs meter never counts down).`);
    }
    if (!next && !earlierOpen && startHobbs < current) {
      fail(400, `Booking not closed: the starting Hobbs (${startHobbs}) cannot be less than the aircraft's current Hobbs ${current.toFixed(1)} (a Hobbs meter never counts down).`);
    }
    if (prev && startHobbs < prev.end_hobbs) {
      fail(400, `Booking not closed: the starting Hobbs (${startHobbs}) cannot be less than ${prev.end_hobbs.toFixed(1)}, where the previous closed flight on this aircraft ended.`);
    }
    if (next && endHobbs > next.start_hobbs) {
      fail(400, `Booking not closed: the ending Hobbs (${endHobbs}) cannot be more than ${next.start_hobbs.toFixed(1)}, where the next closed flight on this aircraft started.`);
    }
    if (endHobbs < startHobbs) {
      fail(400, `Booking not closed: the ending Hobbs (${endHobbs}) cannot be less than the starting Hobbs (${startHobbs}).`);
    }

    const hours = hobbs(endHobbs - startHobbs);
    const chargeCents = Math.round(hours * plane.hourly_rate_cents); // FR_26
    db.prepare(`UPDATE bookings SET status = 'closed', start_hobbs = ?, end_hobbs = ?, charge_cents = ?, hourly_rate_cents = ?,
                closed_at = ? WHERE id = ?`).run(startHobbs, endHobbs, chargeCents, plane.hourly_rate_cents, nowTs, b.id);
    db.prepare('UPDATE aircraft SET current_hobbs = ? WHERE id = ?').run(Math.max(current, endHobbs), plane.id); // FR_21, DP8
    const updated = db.prepare('SELECT * FROM aircraft WHERE id = ?').get(plane.id);
    syncAutoGrounding(db, now, updated); // FR_20, FR_24
    return { hours, chargeCents, updated };
  }).immediate();
  const booking = toBooking(getBookingRow(db, bookingId), user.id);
  const { status } = airworthiness(result.updated, now);
  return {
    booking,
    aircraft: { id: result.updated.id, currentHobbs: result.updated.current_hobbs, status },
    message: `Booking closed: ${result.hours.toFixed(1)} Hobbs hours × $${(result.updated.hourly_rate_cents / 100).toFixed(2)}/hr = $${(result.chargeCents / 100).toFixed(2)}.`
      + (status === 'Grounded' ? ` ${result.updated.tail_number} is now grounded: an inspection is due.` : ''),
  };
}

export function createBooking(db, clock, user, body) {
  const now = clock.now();
  const { start, end } = parseSlot(body, now);
  aircraftFromBody(db, body); // 400 / 404 before the transaction
  const wantStandby = body.standby === true;
  const cfi = body.cfiId !== undefined && body.cfiId !== null ? requireCfiUser(db, body.cfiId) : null;

  const txn = db.transaction(() => {
    const nowTs = localTimestamp(now);
    const plane = findAircraft(db, toId(body.aircraftId));
    if (!plane) fail(404, 'That aircraft does not exist or has been removed from the fleet.');

    // FR_16, FR_17, QR_01: standby requests are checked too (D-32).
    const elig = checkEligibility(db, { pilotId: user.id, plane, start, end, now });
    if (!elig.eligible) throwBlocked(422, plane.tail_number, elig.reasons);

    // FR_12
    if (cfi && cfiBusy(db, cfi.id, start, end)) {
      throwBlocked(409, plane.tail_number, cfiUnavailableReasons(cfi, start, end), { standbyOffered: false });
    }

    // FR_09, FR_10, QR_02
    const conflicts = slotConflicts(db, { plane, start, end, userId: user.id, nowTs });
    let status = 'confirmed';
    if (conflicts.length) {
      const onlyBookings = conflicts.every((c) => c.code === 'OVERLAP');
      if (wantStandby && onlyBookings) status = 'standby'; // FR_09: accepted standby request
      else throwBlocked(409, plane.tail_number, conflicts, { standbyOffered: onlyBookings });
    }

    const info = db
      .prepare(`INSERT INTO bookings (aircraft_id, pilot_id, cfi_id, start_time, end_time, status, requested_at, confirmed_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(plane.id, user.id, cfi?.id ?? null, start, end, status, nowTs, status === 'confirmed' ? nowTs : null);
    if (status === 'confirmed') {
      // FR_10: the renter's own hold on this slot has done its job.
      db.prepare(`UPDATE holds SET released_at = ? WHERE user_id = ? AND aircraft_id = ? AND released_at IS NULL
                    AND start_time < ? AND end_time > ?`).run(nowTs, user.id, plane.id, end, start);
    }
    return Number(info.lastInsertRowid);
  });
  const id = txn.immediate();
  const booking = toBooking(getBookingRow(db, id), user.id);
  const message = booking.status === 'standby'
    ? `You are on standby for ${booking.tailNumber} from ${show(start)} to ${show(end)}. It is confirmed automatically if the current booking is cancelled.`
    : `Booking confirmed: ${booking.tailNumber} from ${show(start)} to ${show(end)}.`;
  return { booking, message };
}
