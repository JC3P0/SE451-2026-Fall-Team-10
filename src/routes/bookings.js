import { Router } from 'express';
import { fail, requireRole } from '../util/http.js';
import { parseLocalDateTime, localDateTime } from '../util/time.js';
import { checkEligibility } from '../services/eligibility.js';
import { aircraftFromBody, createBooking } from '../services/bookings.js';
import { notImplemented } from './notImplemented.js';

// Scheduling: holds, bookings, standby, cancel, CFI, close with Hobbs and charge.
export function bookingRoutes() {
  const r = Router();
  r.post('/holds', notImplemented('FR_10'));
  r.delete('/holds/:id', notImplemented('FR_10'));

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

  r.get('/bookings/mine', notImplemented('FR_11, FR_12'));
  r.get('/bookings/:id', notImplemented('FR_08'));
  r.post('/bookings/:id/cancel', notImplemented('FR_09, FR_11'));
  r.post('/bookings/:id/cfi', notImplemented('FR_12'));
  r.post('/bookings/:id/close', notImplemented('FR_20, FR_21, FR_26'));
  return r;
}
