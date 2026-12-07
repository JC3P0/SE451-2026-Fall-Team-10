import { Router } from 'express';
import { notImplemented } from './notImplemented.js';

// FR_02: only an Administrator creates accounts, each with exactly one of four roles.
export function userRoutes() {
  const r = Router();
  r.get('/users', notImplemented('FR_02'));
  r.post('/users', notImplemented('FR_02'));
  r.get('/cfis', notImplemented('FR_12'));
  return r;
}
