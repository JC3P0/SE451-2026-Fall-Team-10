import { Router } from 'express';
import { fail, requireRole } from '../util/http.js';
import { parseLocalDateTime, localDateTime } from '../util/time.js';
import { checkEligibility } from '../services/eligibility.js';
import {
  addCfi, aircraftFromBody, cancelBooking, closeBooking, createBooking, createHold, getBookingRow, listBookings, toBooking,
} from '../services/bookings.js';
import { localTimestamp } from '../util/time.js';
import { toId } from '../util/http.js';

// Scheduling: holds, bookings, standby, cancel, CFI, close with Hobbs and charge.
export function bookingRoutes() {
  const r = Router();
  // FR_10: hold a slot for 5 minutes (Renter Pilot).
  r.post('/holds', requireRole('Renter Pilot'), (req, res) => {
    const { db, clock } = req.app.locals;
    const { hold, message } = createHold(db, clock, req.user, req.body ?? {});
    res.status(201).json({ hold, message });
  });

  // FR_10: release your own hold.
  r.delete('/holds/:id', (req, res) => {
    const { db, clock } = req.app.locals;
    const id = toId(req.params.id);
    const h = id && db.prepare('SELECT * FROM holds WHERE id = ?').get(id);
    if (!h) fail(404, 'That hold does not exist.');
    if (h.user_id !== req.user.id) fail(403, 'You can only release your own hold.');
    if (!h.released_at) db.prepare('UPDATE holds SET released_at = ? WHERE id = ?').run(localTimestamp(clock.now()), h.id);
    res.json({ message: 'The held time slot was released.' });
  });

  // FR_16, FR_17: the booking panel's eligibility check (Figure 1). start/end default to now.
  r.get('/eligibility', requireRole('Renter Pilot'), (req, res) => {
    const { db, clock } = req.app.locals;
    const now = clock.now();
    const plane = aircraftFromBody(db, req.query, 'Check');
    let start = localDateTime(now);
    let end = start;
    if (req.query.start !== undefined || req.query.end !== undefined) {
      if (!parseLocalDateTime(req.query.start) || !parseLocalDateTime(req.query.end) || req.query.end <= req.query.start) {
        fail(400, 'start and end must be date-times like 2027-02-02T10:00, with end after start.');
      }
      ({ start, end } = req.query);
    }
    const { eligible, checks, reasons } = checkEligibility(db, { pilotId: req.user.id, plane, start, end, now });
    res.json({ eligible, checks, reasons });
  });

  // FR_08, FR_09, FR_10, FR_12, FR_16, FR_17, QR_01, QR_02: only Renter Pilots book (D-04).
  r.post('/bookings', requireRole('Renter Pilot'), (req, res) => {
    const { db, clock } = req.app.locals;
    const { booking, message } = createBooking(db, clock, req.user, req.body ?? {});
    res.status(201).json({ booking, message });
  });

  // FR_08, FR_11, FR_12: bookings where the user is the pilot or the CFI (D-35).
  r.get('/bookings/mine', (req, res) => {
    const { db } = req.app.locals;
    const uid = req.user.id;
    res.json({ bookings: listBookings(db, 'b.pilot_id = ? OR b.cfi_id = ?', [uid, uid]).map((b) => toBooking(b, uid)) });
  });

  // FR_08: one booking, for its pilot, its CFI, Mechanics and Administrators.
  r.get('/bookings/:id', (req, res) => {
    const { db } = req.app.locals;
    const id = toId(req.params.id);
    const row = id && getBookingRow(db, id);
    if (!row) fail(404, 'That booking does not exist.');
    const uid = req.user.id;
    if (row.pilot_id !== uid && row.cfi_id !== uid && !['Mechanic', 'Administrator'].includes(req.user.role)) {
      fail(403, 'You can only view your own bookings.');
    }
    res.json({ booking: toBooking(row, uid) });
  });

  // FR_11, FR_09: cancel your own future booking; standby requests are promoted in order.
  r.post('/bookings/:id/cancel', (req, res) => {
    const { db, clock } = req.app.locals;
    const id = toId(req.params.id);
    if (!id) fail(404, 'That booking does not exist.');
    res.json(cancelBooking(db, clock, req.user, id));
  });

  // FR_12: add an available CFI to your own booking.
  r.post('/bookings/:id/cfi', (req, res) => {
    const { db, clock } = req.app.locals;
    const id = toId(req.params.id);
    if (!id) fail(404, 'That booking does not exist.');
    res.json(addCfi(db, clock, req.user, id, req.body?.cfiId));
  });
  // FR_21, FR_26, FR_20: close your started booking with the ending Hobbs.
  r.post('/bookings/:id/close', (req, res) => {
    const { db, clock } = req.app.locals;
    const id = toId(req.params.id);
    if (!id) fail(404, 'That booking does not exist.');
    res.json(closeBooking(db, clock, req.user, id, req.body?.endingHobbs, req.body?.startingHobbs)); // D-111: optional starting Hobbs
  });
  return r;
}
