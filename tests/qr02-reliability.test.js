// QR_02 Reliability - Conflict-free scheduling (spec Section 3.4)
// Fit criterion: in a load test where 100 simulated users request the same aircraft and time
// slot within 1 second, exactly 1 booking is confirmed and the other 99 users are offered a
// standby booking. The test is repeated 10 times with 0 overlaps.
//
// This test runs the app on a real HTTP port with a temporary database FILE (not :memory:),
// so requests are truly concurrent at the HTTP level.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import {
  PASSWORD, makeApp, createMechanic, createRenter, createAircraft, bookingsFor,
  overlappingConfirmedPairs, loginAs,
} from './helpers/fixtures.js';
import { slot } from './helpers/time.js';

const USERS = 100;
const ROUNDS = 10;

let ctx;
let server;
let base;
let cookies = [];
let renters = [];

/** Log in over real HTTP and return the session cookie ('' if login failed). */
async function httpLogin(email) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const setCookie = res.headers.getSetCookie?.() ?? [];
  return setCookie.map((c) => c.split(';')[0]).join('; ');
}

async function post(path, cookie, body) {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, body: json };
}

beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'aero-qr02-'));
  ctx = makeApp({ dbPath: join(dir, 'aero.db') });
  server = ctx.app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
  for (let i = 0; i < USERS; i++) {
    renters.push(createRenter(ctx.db, ctx.clock, { name: `Load Pilot ${i + 1}`, email: `load${i + 1}@aero.test` }));
  }
  cookies = await Promise.all(renters.map((r) => httpLogin(r.email)));
}, 60000);

afterAll(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
  ctx?.db.close();
});

describe('QR_02 Reliability: conflict-free scheduling', () => {
  it('QR_02: 100 parallel requests for the same aircraft and slot -> exactly 1 confirmed, 99 offered standby; 10 rounds, 0 overlaps, each round under 1 second', async () => {
    const { db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N67890' });
    const summary = [];
    for (let round = 0; round < ROUNDS; round++) {
      const body = { aircraftId: plane.id, start: slot(clock, round + 1, '10:00'), end: slot(clock, round + 1, '12:00') };
      const t0 = performance.now();
      const results = await Promise.all(cookies.map((c) => post('/api/bookings', c, body)));
      const ms = Math.round(performance.now() - t0);
      const confirmed = results.filter((r) => r.status === 201 && r.body?.booking?.status === 'confirmed').length;
      const offered = results.filter((r) => r.status === 409 && r.body?.standbyOffered === true).length;
      summary.push({ round: round + 1, confirmed, offeredStandby: offered, ms });
      expect(confirmed, `round ${round + 1}`).toBe(1);
      expect(offered, `round ${round + 1}`).toBe(USERS - 1);
      expect(ms, `round ${round + 1} took ${ms} ms`).toBeLessThan(1000);
    }
    console.log('QR_02 load test:', JSON.stringify(summary));
    expect(bookingsFor(db, plane.id, 'confirmed')).toHaveLength(ROUNDS);
    expect(overlappingConfirmedPairs(db)).toBe(0);
  }, 60000);

  it('QR_02: 100 parallel requests that accept standby -> exactly 1 confirmed and 99 standby requests stored', async () => {
    const { db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N12345' });
    const body = { aircraftId: plane.id, start: slot(clock, 1, '14:00'), end: slot(clock, 1, '16:00'), standby: true };
    const results = await Promise.all(cookies.map((c) => post('/api/bookings', c, body)));
    expect(results.filter((r) => r.status === 201).length).toBe(USERS);
    expect(bookingsFor(db, plane.id, 'confirmed')).toHaveLength(1);
    expect(bookingsFor(db, plane.id, 'standby')).toHaveLength(USERS - 1);
    expect(overlappingConfirmedPairs(db)).toBe(0);
  }, 30000);

  it('QR_02: 100 parallel requests with partly overlapping times still never store an overlap', async () => {
    const { db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N24680' });
    const times = ['08:00', '08:30', '09:00', '09:30', '10:00'];
    const results = await Promise.all(cookies.map((c, i) => {
      const s = times[i % times.length];
      const [h, m] = s.split(':').map(Number);
      const e = `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      return post('/api/bookings', c, { aircraftId: plane.id, start: slot(clock, 2, s), end: slot(clock, 2, e) });
    }));
    const confirmed = results.filter((r) => r.status === 201).length;
    expect(confirmed).toBeGreaterThanOrEqual(1);
    expect(confirmed).toBeLessThanOrEqual(3); // at most 08:00, 09:00, 10:00 can coexist
    expect(results.every((r) => r.status === 201 || r.status === 409)).toBe(true);
    expect(overlappingConfirmedPairs(db)).toBe(0);
  }, 30000);

  it('QR_02: 100 parallel 5-minute holds on the same slot -> exactly 1 hold is granted', async () => {
    const { db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N13579' });
    const body = { aircraftId: plane.id, start: slot(clock, 3, '10:00'), end: slot(clock, 3, '12:00') };
    const results = await Promise.all(cookies.map((c) => post('/api/holds', c, body)));
    expect(results.filter((r) => r.status === 201).length).toBe(1);
    expect(results.filter((r) => r.status === 409).length).toBe(USERS - 1);
  }, 30000);

  it('QR_02: a maintenance block that overlaps a confirmed booking is refused (409)', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N55555' });
    const pilot = await loginAs(app, renters[0]);
    const bookRes = await pilot.post('/api/bookings').send({ aircraftId: plane.id, start: slot(clock, 4, '10:00'), end: slot(clock, 4, '12:00') });
    expect(bookRes.status).toBe(201);
    const mech = await loginAs(app, createMechanic(db, clock));
    const bad = await mech.post(`/api/aircraft/${plane.id}/maintenance-blocks`).send({ start: slot(clock, 4, '11:00'), end: slot(clock, 4, '15:00'), reason: 'Oil change' });
    expect(bad.status).toBe(409);
    const ok = await mech.post(`/api/aircraft/${plane.id}/maintenance-blocks`).send({ start: slot(clock, 4, '12:00'), end: slot(clock, 4, '15:00'), reason: 'Oil change' });
    expect(ok.status).toBe(201);
    expect(ok.body.block).toMatchObject({ aircraftId: plane.id, start: slot(clock, 4, '12:00'), end: slot(clock, 4, '15:00') });
    const renterTry = await pilot.post(`/api/aircraft/${plane.id}/maintenance-blocks`).send({ start: slot(clock, 5, '12:00'), end: slot(clock, 5, '15:00') });
    expect(renterTry.status).toBe(403);
  });
});
