import { Router } from 'express';
import { notImplemented } from './notImplemented.js';

// Fleet, aircraft details, maintenance data, logbook scans, airworthiness, squawks, calendar.
export function aircraftRoutes() {
  const r = Router();
  r.get('/aircraft', notImplemented('FR_03'));
  r.post('/aircraft', notImplemented('FR_25'));
  r.get('/aircraft/:id', notImplemented('FR_04, FR_05, FR_22'));
  r.put('/aircraft/:id', notImplemented('FR_25'));
  r.delete('/aircraft/:id', notImplemented('FR_25'));

  r.put('/aircraft/:id/maintenance', notImplemented('FR_05, FR_20'));
  r.post('/aircraft/:id/ground', notImplemented('FR_19, FR_24'));
  r.post('/aircraft/:id/return-to-service', notImplemented('FR_19'));

  r.get('/aircraft/:id/logbook', notImplemented('FR_06'));
  r.post('/aircraft/:id/logbook', notImplemented('FR_06'));
  r.get('/logbook/:pageId/file', notImplemented('FR_06'));

  r.get('/aircraft/:id/calendar', notImplemented('FR_07'));
  r.get('/schedule', notImplemented('FR_07'));
  r.post('/aircraft/:id/maintenance-blocks', notImplemented('FR_07, FR_09, QR_02'));

  r.post('/aircraft/:id/squawks', notImplemented('FR_22, FR_23'));
  r.get('/squawks', notImplemented('FR_22'));
  return r;
}
