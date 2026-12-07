import { Router } from 'express';
import { notImplemented } from './notImplemented.js';

// Scheduling: holds, bookings, standby, cancel, CFI, close with Hobbs and charge.
export function bookingRoutes() {
  const r = Router();
  r.post('/holds', notImplemented('FR_10'));
  r.delete('/holds/:id', notImplemented('FR_10'));

  r.get('/eligibility', notImplemented('FR_16, FR_17'));

  r.post('/bookings', notImplemented('FR_08, FR_09, FR_16, FR_17, QR_01, QR_02'));
  r.get('/bookings/mine', notImplemented('FR_11, FR_12'));
  r.get('/bookings/:id', notImplemented('FR_08'));
  r.post('/bookings/:id/cancel', notImplemented('FR_09, FR_11'));
  r.post('/bookings/:id/cfi', notImplemented('FR_12'));
  r.post('/bookings/:id/close', notImplemented('FR_20, FR_21, FR_26'));
  return r;
}
