import { Router } from 'express';
import { notImplemented } from './notImplemented.js';

// Pilot credentials, uploads, and CFI endorsement review.
export function credentialRoutes() {
  const r = Router();
  r.get('/credentials', notImplemented('FR_15'));
  r.post('/credentials/uploads', notImplemented('FR_13, FR_14, FR_15'));
  r.get('/documents/:id/file', notImplemented('FR_13, FR_14'));

  r.get('/endorsements/pending', notImplemented('FR_14'));
  r.post('/endorsements/:id/approve', notImplemented('FR_14'));
  r.post('/endorsements/:id/reject', notImplemented('FR_14'));
  return r;
}
