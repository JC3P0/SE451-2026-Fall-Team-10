import { Router } from 'express';
import { notImplemented } from './notImplemented.js';

// Demo tools (KIT DEMO_PLAN.md §1). Development aid, not a spec requirement.
// Only mounted when NODE_ENV !== 'production'. Implemented in Phase 2/3.
export function demoRoutes() {
  const r = Router();
  r.get('/demo/clock', notImplemented('demo'));
  r.post('/demo/clock', notImplemented('demo'));
  r.post('/demo/run-daily-jobs', notImplemented('FR_18, FR_20, FR_24'));
  r.get('/demo/outbox', notImplemented('FR_18, FR_23, FR_24'));
  r.post('/demo/reset', notImplemented('demo'));
  return r;
}
