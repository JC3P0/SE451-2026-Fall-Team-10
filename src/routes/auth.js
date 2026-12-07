import { Router } from 'express';
import { notImplemented } from './notImplemented.js';

// FR_01: log in with email and password. There is deliberately no sign-up route (FR_02).
export function authRoutes() {
  const r = Router();
  r.post('/auth/login', notImplemented('FR_01'));
  r.post('/auth/logout', notImplemented('FR_01'));
  r.get('/auth/me', notImplemented('FR_01'));
  return r;
}
