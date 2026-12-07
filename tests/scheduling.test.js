// Scheduling: FR_07, FR_08, FR_09, FR_10, FR_11, FR_12
import { beforeEach, describe, expect, it } from 'vitest';
import {
  makeApp, createAdmin, createMechanic, createCfi, createRenter, createAircraft, setCurrency,
  insertBooking, insertMaintenanceBlock, bookingsFor, bookingRow, loginAs, book,
  expectConflict, overlappingConfirmedPairs,
} from './helpers/fixtures.js';
import { dateFromNow, slot, localTimestamp } from './helpers/time.js';

let ctx;
beforeEach(() => {
  ctx = makeApp(); // now = Monday 2027-02-01 08:00 local
});

/** Two eligible renters, logged in, and one airworthy aircraft. */
async function twoRenters() {
  const { app, db, clock } = ctx;
  const plane = createAircraft(db, clock, { tailNumber: 'N67890' });
  const pat = createRenter(db, clock, { name: 'Pat Pilot' });
  const jordan = createRenter(db, clock, { name: 'Jordan Pilot' });
  return { plane, pat, jordan, patAgent: await loginAs(app, pat), jordanAgent: await loginAs(app, jordan) };
}

describe('FR_07 Day and week calendar', () => {
  it('FR_07: calendar returns the bookings and maintenance blocks of an aircraft for a given day', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    const other = createAircraft(db, clock);
    const pilot = createRenter(db, clock);
    const b1 = insertBooking(db, clock, { aircraftId: plane.id, pilotId: pilot.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
    insertBooking(db, clock, { aircraftId: plane.id, pilotId: pilot.id, start: slot(clock, 2, '10:00'), end: slot(clock, 2, '12:00') });
    insertBooking(db, clock, { aircraftId: other.id, pilotId: pilot.id, start: slot(clock, 1, '13:00'), end: slot(clock, 1, '14:00') });
    const m1 = insertMaintenanceBlock(db, clock, { aircraftId: plane.id, start: slot(clock, 1, '08:00'), end: slot(clock, 1, '09:30') });

    const agent = await loginAs(app, pilot);
    const res = await agent.get(`/api/aircraft/${plane.id}/calendar?view=day&date=${dateFromNow(clock, 1)}`);
    expect(res.status).toBe(200);
    expect(res.body.view).toBe('day');
    expect(res.body.bookings.map((b) => b.id)).toEqual([b1]);
    expect(res.body.bookings[0]).toMatchObject({ start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00'), status: 'confirmed' });
    expect(res.body.maintenanceBlocks.map((m) => m.id)).toEqual([m1]);
    expect(res.body.maintenanceBlocks[0]).toMatchObject({ start: slot(clock, 1, '08:00'), end: slot(clock, 1, '09:30') });
  });

  it('FR_07: calendar returns a Monday-to-Sunday week containing the given date', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    const pilot = createRenter(db, clock);
    // now is Monday; +1 = Tue, +3 = Thu, +6 = Sun (same week), +7 = next Monday
    const tue = insertBooking(db, clock, { aircraftId: plane.id, pilotId: pilot.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
    const thu = insertBooking(db, clock, { aircraftId: plane.id, pilotId: pilot.id, start: slot(clock, 3, '09:00'), end: slot(clock, 3, '10:00') });
    const sun = insertBooking(db, clock, { aircraftId: plane.id, pilotId: pilot.id, start: slot(clock, 6, '15:00'), end: slot(clock, 6, '16:00') });
    insertBooking(db, clock, { aircraftId: plane.id, pilotId: pilot.id, start: slot(clock, 7, '10:00'), end: slot(clock, 7, '12:00') });
    const mb = insertMaintenanceBlock(db, clock, { aircraftId: plane.id, start: slot(clock, 4, '08:00'), end: slot(clock, 4, '12:00') });

    const agent = await loginAs(app, pilot);
    const res = await agent.get(`/api/aircraft/${plane.id}/calendar?view=week&date=${dateFromNow(clock, 3)}`);
    expect(res.status).toBe(200);
    expect(res.body.view).toBe('week');
    expect(res.body.from).toBe(`${dateFromNow(clock, 0)}T00:00`);
    expect(res.body.to).toBe(`${dateFromNow(clock, 7)}T00:00`);
    expect(res.body.bookings.map((b) => b.id).sort((a, b) => a - b)).toEqual([tue, thu, sun]);
    expect(res.body.maintenanceBlocks.map((m) => m.id)).toEqual([mb]);
  });

  it('FR_07: cancelled bookings and standby requests are not shown as booked', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    const pilot = createRenter(db, clock);
    insertBooking(db, clock, { aircraftId: plane.id, pilotId: pilot.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00'), status: 'cancelled' });
    insertBooking(db, clock, { aircraftId: plane.id, pilotId: pilot.id, start: slot(clock, 1, '13:00'), end: slot(clock, 1, '14:00'), status: 'standby' });
    const agent = await loginAs(app, pilot);
    const res = await agent.get(`/api/aircraft/${plane.id}/calendar?view=day&date=${dateFromNow(clock, 1)}`);
    expect(res.status).toBe(200);
    expect(res.body.bookings).toEqual([]);
  });

  it('FR_07: invalid view or date returns 400', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    const agent = await loginAs(app, createRenter(db, clock));
    const a = await agent.get(`/api/aircraft/${plane.id}/calendar?view=month&date=${dateFromNow(clock, 1)}`);
    const b = await agent.get(`/api/aircraft/${plane.id}/calendar?view=day&date=02/02/2027`);
    expect(a.status).toBe(400);
    expect(b.status).toBe(400);
  });

  it('FR_07: fleet schedule returns every aircraft with its bookings and blocks for a day', async () => {
    const { app, db, clock } = ctx;
    const a = createAircraft(db, clock, { tailNumber: 'N12345' });
    const b = createAircraft(db, clock, { tailNumber: 'N24680', grounded: true });
    const pilot = createRenter(db, clock);
    const bk = insertBooking(db, clock, { aircraftId: a.id, pilotId: pilot.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
    const mb = insertMaintenanceBlock(db, clock, { aircraftId: b.id, start: slot(clock, 1, '08:00'), end: slot(clock, 1, '12:00') });
    const agent = await loginAs(app, pilot);
    const res = await agent.get(`/api/schedule?view=day&date=${dateFromNow(clock, 1)}`);
    expect(res.status).toBe(200);
    const byTail = Object.fromEntries(res.body.aircraft.map((x) => [x.tailNumber, x]));
    expect(byTail.N12345.bookings.map((x) => x.id)).toEqual([bk]);
    expect(byTail.N12345.status).toBe('Airworthy');
    expect(byTail.N24680.maintenanceBlocks.map((x) => x.id)).toEqual([mb]);
    expect(byTail.N24680.status).toBe('Grounded');
  });
});

describe('FR_08 Book an available aircraft in 30-minute increments', () => {
  it('FR_08: a renter can book an available aircraft with start/end on 30-minute boundaries', async () => {
    const { db } = ctx;
    const { plane, pat, patAgent } = await twoRenters();
    const start = slot(ctx.clock, 1, '10:00');
    const end = slot(ctx.clock, 1, '12:30');
    const res = await book(patAgent, { aircraftId: plane.id, start, end });
    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({ aircraftId: plane.id, pilotId: pat.id, start, end, status: 'confirmed', cfiId: null });
    expect(typeof res.body.message).toBe('string');
    const rows = bookingsFor(db, plane.id, 'confirmed');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ pilot_id: pat.id, start_time: start, end_time: end });
  });

  it('FR_08: the new booking appears in the renter\'s own bookings list', async () => {
    const { plane, patAgent } = await twoRenters();
    const res = await book(patAgent, { aircraftId: plane.id, start: slot(ctx.clock, 1, '10:00'), end: slot(ctx.clock, 1, '11:00') });
    expect(res.status).toBe(201);
    const mine = await patAgent.get('/api/bookings/mine');
    expect(mine.status).toBe(200);
    expect(mine.body.bookings.map((b) => b.id)).toContain(res.body.booking.id);
    const detail = await patAgent.get(`/api/bookings/${res.body.booking.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.booking.tailNumber).toBe('N67890');
  });

  const BAD_TIMES = [
    ['start not on a 30-minute boundary (10:15)', '10:15', '12:00'],
    ['end not on a 30-minute boundary (12:45)', '10:00', '12:45'],
    ['start with a non-zero minute (10:01)', '10:01', '11:00'],
    ['end equal to start', '10:00', '10:00'],
    ['end before start', '12:00', '10:00'],
  ];
  for (const [label, s, e] of BAD_TIMES) {
    it(`FR_08: ${label} returns 400 and stores nothing`, async () => {
      const { db, clock } = ctx;
      const { plane, patAgent } = await twoRenters();
      const res = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, s), end: slot(clock, 1, e) });
      expect(res.status).toBe(400);
      expect(typeof res.body.error).toBe('string');
      expect(bookingsFor(db, plane.id)).toHaveLength(0);
    });
  }

  it('FR_08: a start time in the past returns 400', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent } = await twoRenters();
    // now is 08:00 today; 07:00-09:00 starts in the past
    const res = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 0, '07:00'), end: slot(clock, 0, '09:00') });
    expect(res.status).toBe(400);
    const yesterday = await book(patAgent, { aircraftId: plane.id, start: slot(clock, -1, '10:00'), end: slot(clock, -1, '11:00') });
    expect(yesterday.status).toBe(400);
    expect(bookingsFor(db, plane.id)).toHaveLength(0);
  });

  it('FR_08: missing or malformed fields return 400; an unknown aircraft returns 404', async () => {
    const { clock } = ctx;
    const { plane, patAgent } = await twoRenters();
    const s = slot(clock, 1, '10:00');
    const e = slot(clock, 1, '11:00');
    expect((await book(patAgent, { start: s, end: e })).status).toBe(400);
    expect((await book(patAgent, { aircraftId: plane.id, end: e })).status).toBe(400);
    expect((await book(patAgent, { aircraftId: plane.id, start: s })).status).toBe(400);
    expect((await book(patAgent, { aircraftId: plane.id, start: 'tomorrow 10am', end: e })).status).toBe(400);
    expect((await book(patAgent, { aircraftId: 9999, start: s, end: e })).status).toBe(404);
  });

  it('FR_08: only Renter Pilots create bookings; a Mechanic or Administrator gets 403', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    for (const u of [createMechanic(db, clock), createAdmin(db, clock)]) {
      const agent = await loginAs(app, u);
      expect(agent.loginResponse.status).toBe(200);
      const res = await book(agent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '11:00') });
      expect(res.status, u.role).toBe(403);
    }
    expect(bookingsFor(db, plane.id)).toHaveLength(0);
  });
});

describe('FR_09 No overlapping confirmed bookings; standby instead', () => {
  it('FR_09: a booking that overlaps a confirmed booking is not confirmed and standby is offered', async () => {
    const { db, clock } = ctx;
    const { plane, pat, patAgent, jordanAgent } = await twoRenters();
    const first = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
    expect(first.status).toBe(201);
    const second = await book(jordanAgent, { aircraftId: plane.id, start: slot(clock, 1, '11:00'), end: slot(clock, 1, '13:00') });
    expectConflict(second, { code: 'OVERLAP', standbyOffered: true });
    const confirmed = bookingsFor(db, plane.id, 'confirmed');
    expect(confirmed).toHaveLength(1);
    expect(confirmed[0].pilot_id).toBe(pat.id);
    expect(bookingsFor(db, plane.id, 'standby')).toHaveLength(0); // only offered, not yet accepted
  });

  it('FR_09: an exact-duplicate and an enclosing request are both refused', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent, jordanAgent } = await twoRenters();
    expect((await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') })).status).toBe(201);
    expectConflict(await book(jordanAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') }), { code: 'OVERLAP' });
    expectConflict(await book(jordanAgent, { aircraftId: plane.id, start: slot(clock, 1, '09:00'), end: slot(clock, 1, '13:00') }), { code: 'OVERLAP' });
    expectConflict(await book(jordanAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:30'), end: slot(clock, 1, '11:30') }), { code: 'OVERLAP' });
    expect(bookingsFor(db, plane.id, 'confirmed')).toHaveLength(1);
  });

  it('FR_09: a booking that overlaps a maintenance block is not confirmed (no standby offered)', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent } = await twoRenters();
    insertMaintenanceBlock(db, clock, { aircraftId: plane.id, start: slot(clock, 1, '08:00'), end: slot(clock, 1, '12:00') });
    const res = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '11:00'), end: slot(clock, 1, '13:00') });
    expectConflict(res, { code: 'MAINTENANCE_BLOCK', standbyOffered: false });
    expect(bookingsFor(db, plane.id, 'confirmed')).toHaveLength(0);
    const standby = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '11:00'), end: slot(clock, 1, '13:00'), standby: true });
    expect(standby.status).toBe(409);
    expect(bookingsFor(db, plane.id)).toHaveLength(0);
  });

  it('FR_09: adjacent bookings (10:00-12:00 and 12:00-14:00) are both allowed', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent, jordanAgent } = await twoRenters();
    expect((await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') })).status).toBe(201);
    expect((await book(jordanAgent, { aircraftId: plane.id, start: slot(clock, 1, '12:00'), end: slot(clock, 1, '14:00') })).status).toBe(201);
    expect((await book(jordanAgent, { aircraftId: plane.id, start: slot(clock, 1, '08:00'), end: slot(clock, 1, '10:00') })).status).toBe(201);
    expect(bookingsFor(db, plane.id, 'confirmed')).toHaveLength(3);
  });

  it('FR_09: a booking adjacent to a maintenance block is allowed', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent } = await twoRenters();
    insertMaintenanceBlock(db, clock, { aircraftId: plane.id, start: slot(clock, 1, '08:00'), end: slot(clock, 1, '12:00') });
    const res = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '12:00'), end: slot(clock, 1, '13:00') });
    expect(res.status).toBe(201);
  });

  it('FR_09: the same time on a DIFFERENT aircraft is allowed', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent, jordanAgent } = await twoRenters();
    const other = createAircraft(db, clock, { tailNumber: 'N12345' });
    expect((await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') })).status).toBe(201);
    expect((await book(jordanAgent, { aircraftId: other.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') })).status).toBe(201);
  });

  it('FR_09: a cancelled booking no longer blocks its slot', async () => {
    const { db, clock } = ctx;
    const { plane, pat, jordanAgent } = await twoRenters();
    insertBooking(db, clock, { aircraftId: plane.id, pilotId: pat.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00'), status: 'cancelled' });
    const res = await book(jordanAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
    expect(res.status).toBe(201);
  });

  it('FR_09: accepting standby stores a standby request; cancelling the confirmed booking confirms it automatically', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent, jordan, jordanAgent } = await twoRenters();
    const s = slot(clock, 1, '10:00');
    const e = slot(clock, 1, '12:00');
    const original = await book(patAgent, { aircraftId: plane.id, start: s, end: e });
    expect(original.status).toBe(201);

    const sb = await book(jordanAgent, { aircraftId: plane.id, start: s, end: e, standby: true });
    expect(sb.status).toBe(201);
    expect(sb.body.booking).toMatchObject({ status: 'standby', pilotId: jordan.id, start: s, end: e });
    const mine = await jordanAgent.get('/api/bookings/mine');
    expect(mine.body.bookings.find((b) => b.id === sb.body.booking.id).status).toBe('standby');

    const cancel = await patAgent.post(`/api/bookings/${original.body.booking.id}/cancel`);
    expect(cancel.status).toBe(200);
    expect(cancel.body.booking.status).toBe('cancelled');
    expect(cancel.body.promoted.map((b) => b.id)).toEqual([sb.body.booking.id]);

    expect(bookingRow(db, sb.body.booking.id).status).toBe('confirmed');
    const after = await jordanAgent.get('/api/bookings/mine');
    expect(after.body.bookings.find((b) => b.id === sb.body.booking.id).status).toBe('confirmed');
    expect(overlappingConfirmedPairs(db)).toBe(0);
  });

  it('FR_09: with two standby requests, they are confirmed in the order requested (first wins; second stays standby)', async () => {
    const { app, db, clock } = ctx;
    const { plane, patAgent } = await twoRenters();
    const riley = createRenter(db, clock, { name: 'Riley' });
    const taylor = createRenter(db, clock, { name: 'Taylor' });
    const rileyAgent = await loginAs(app, riley);
    const taylorAgent = await loginAs(app, taylor);
    const s = slot(clock, 1, '10:00');
    const e = slot(clock, 1, '12:00');
    const original = await book(patAgent, { aircraftId: plane.id, start: s, end: e });
    expect(original.status).toBe(201);

    const first = await book(rileyAgent, { aircraftId: plane.id, start: s, end: e, standby: true });
    clock.advanceMinutes(1);
    const second = await book(taylorAgent, { aircraftId: plane.id, start: s, end: e, standby: true });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    expect((await patAgent.post(`/api/bookings/${original.body.booking.id}/cancel`)).status).toBe(200);
    expect(bookingRow(db, first.body.booking.id).status).toBe('confirmed');
    expect(bookingRow(db, second.body.booking.id).status).toBe('standby');
    expect(overlappingConfirmedPairs(db)).toBe(0);
  });

  it('FR_09: a standby request whose pilot has since become ineligible is skipped and the next is confirmed', async () => {
    const { app, db, clock } = ctx;
    const { plane, patAgent } = await twoRenters();
    const riley = createRenter(db, clock, { name: 'Riley' });
    const taylor = createRenter(db, clock, { name: 'Taylor' });
    const rileyAgent = await loginAs(app, riley);
    const taylorAgent = await loginAs(app, taylor);
    const s = slot(clock, 2, '10:00');
    const e = slot(clock, 2, '12:00');
    const original = await book(patAgent, { aircraftId: plane.id, start: s, end: e });
    const first = await book(rileyAgent, { aircraftId: plane.id, start: s, end: e, standby: true });
    clock.advanceMinutes(1);
    const second = await book(taylorAgent, { aircraftId: plane.id, start: s, end: e, standby: true });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    // Riley's medical has now expired (FR_16).
    setCurrency(db, clock, riley.id, 'medical', dateFromNow(clock, -1));

    expect((await patAgent.post(`/api/bookings/${original.body.booking.id}/cancel`)).status).toBe(200);
    expect(bookingRow(db, first.body.booking.id).status).not.toBe('confirmed');
    expect(bookingRow(db, second.body.booking.id).status).toBe('confirmed');
  });

  it('FR_09: a standby request on a free slot is simply confirmed', async () => {
    const { clock } = ctx;
    const { plane, patAgent } = await twoRenters();
    const res = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '15:00'), end: slot(clock, 1, '16:00'), standby: true });
    expect(res.status).toBe(201);
    expect(res.body.booking.status).toBe('confirmed');
  });
});

describe('FR_10 Five-minute hold on a selected slot', () => {
  it('FR_10: selecting a slot creates a 5-minute hold; another renter cannot book or hold it during the hold', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent, jordanAgent } = await twoRenters();
    const s = slot(clock, 1, '10:00');
    const e = slot(clock, 1, '12:00');
    const hold = await patAgent.post('/api/holds').send({ aircraftId: plane.id, start: s, end: e });
    expect(hold.status).toBe(201);
    const expected = clock.now();
    expected.setMinutes(expected.getMinutes() + 5);
    expect(hold.body.hold).toMatchObject({ aircraftId: plane.id, start: s, end: e, expiresAt: localTimestamp(expected) });

    clock.advanceMinutes(4);
    clock.advanceSeconds(59);
    const res = await book(jordanAgent, { aircraftId: plane.id, start: s, end: e });
    expectConflict(res, { code: 'HOLD' });
    const res2 = await book(jordanAgent, { aircraftId: plane.id, start: slot(clock, 1, '11:30'), end: slot(clock, 1, '13:00') });
    expectConflict(res2, { code: 'HOLD' });
    const otherHold = await jordanAgent.post('/api/holds').send({ aircraftId: plane.id, start: s, end: e });
    expect(otherHold.status).toBe(409);
    expect(bookingsFor(db, plane.id, 'confirmed')).toHaveLength(0);
  });

  it('FR_10: after 5 minutes the hold has expired and another renter can book the slot', async () => {
    const { db, clock } = ctx;
    const { plane, jordan, patAgent, jordanAgent } = await twoRenters();
    const s = slot(clock, 1, '10:00');
    const e = slot(clock, 1, '12:00');
    expect((await patAgent.post('/api/holds').send({ aircraftId: plane.id, start: s, end: e })).status).toBe(201);
    clock.advanceMinutes(5);
    clock.advanceSeconds(1);
    const res = await book(jordanAgent, { aircraftId: plane.id, start: s, end: e });
    expect(res.status).toBe(201);
    expect(res.body.booking.status).toBe('confirmed');
    expect(bookingsFor(db, plane.id, 'confirmed')[0].pilot_id).toBe(jordan.id);
  });

  it('FR_10: the renter holding the slot can complete the booking within 5 minutes', async () => {
    const { db, clock } = ctx;
    const { plane, pat, patAgent, jordanAgent } = await twoRenters();
    const s = slot(clock, 1, '10:00');
    const e = slot(clock, 1, '12:00');
    const hold = await patAgent.post('/api/holds').send({ aircraftId: plane.id, start: s, end: e });
    expect(hold.status).toBe(201);
    clock.advanceMinutes(4);
    const res = await book(patAgent, { aircraftId: plane.id, start: s, end: e, holdId: hold.body.hold.id });
    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({ status: 'confirmed', pilotId: pat.id });
    // The slot is now a confirmed booking: Jordan is offered standby, not told it is held.
    const late = await book(jordanAgent, { aircraftId: plane.id, start: s, end: e });
    expectConflict(late, { code: 'OVERLAP', standbyOffered: true });
    expect(bookingsFor(db, plane.id, 'confirmed')).toHaveLength(1);
  });

  it('FR_10: a hold cannot be placed on a booked slot or a maintenance block (409)', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent, jordanAgent } = await twoRenters();
    expect((await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') })).status).toBe(201);
    insertMaintenanceBlock(db, clock, { aircraftId: plane.id, start: slot(clock, 1, '14:00'), end: slot(clock, 1, '16:00') });
    expect((await jordanAgent.post('/api/holds').send({ aircraftId: plane.id, start: slot(clock, 1, '11:00'), end: slot(clock, 1, '12:00') })).status).toBe(409);
    expect((await jordanAgent.post('/api/holds').send({ aircraftId: plane.id, start: slot(clock, 1, '15:00'), end: slot(clock, 1, '17:00') })).status).toBe(409);
  });

  it('FR_10: hold times follow the same 30-minute rules as bookings (400)', async () => {
    const { clock } = ctx;
    const { plane, patAgent } = await twoRenters();
    const res = await patAgent.post('/api/holds').send({ aircraftId: plane.id, start: slot(clock, 1, '10:10'), end: slot(clock, 1, '11:00') });
    expect(res.status).toBe(400);
  });

  it('FR_10: releasing a hold frees the slot immediately', async () => {
    const { clock } = ctx;
    const { plane, patAgent, jordanAgent } = await twoRenters();
    const s = slot(clock, 1, '10:00');
    const e = slot(clock, 1, '12:00');
    const hold = await patAgent.post('/api/holds').send({ aircraftId: plane.id, start: s, end: e });
    expect(hold.status).toBe(201);
    expect((await jordanAgent.delete(`/api/holds/${hold.body.hold.id}`)).status).toBe(403);
    expect((await patAgent.delete(`/api/holds/${hold.body.hold.id}`)).status).toBe(200);
    expect((await book(jordanAgent, { aircraftId: plane.id, start: s, end: e })).status).toBe(201);
  });
});

describe('FR_11 Cancel own future booking', () => {
  it('FR_11: a renter can cancel their own future booking and the slot becomes free', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent, jordanAgent } = await twoRenters();
    const s = slot(clock, 1, '10:00');
    const e = slot(clock, 1, '12:00');
    const res = await book(patAgent, { aircraftId: plane.id, start: s, end: e });
    const cancel = await patAgent.post(`/api/bookings/${res.body.booking.id}/cancel`);
    expect(cancel.status).toBe(200);
    expect(cancel.body.booking.status).toBe('cancelled');
    expect(typeof cancel.body.message).toBe('string');
    expect(bookingRow(db, res.body.booking.id).status).toBe('cancelled');
    expect((await book(jordanAgent, { aircraftId: plane.id, start: s, end: e })).status).toBe(201);
  });

  it('FR_11: a renter can withdraw their own standby request', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent, jordanAgent } = await twoRenters();
    const s = slot(clock, 1, '10:00');
    const e = slot(clock, 1, '12:00');
    expect((await book(patAgent, { aircraftId: plane.id, start: s, end: e })).status).toBe(201);
    const sb = await book(jordanAgent, { aircraftId: plane.id, start: s, end: e, standby: true });
    const cancel = await jordanAgent.post(`/api/bookings/${sb.body.booking.id}/cancel`);
    expect(cancel.status).toBe(200);
    expect(bookingRow(db, sb.body.booking.id).status).toBe('cancelled');
  });

  it('FR_11: a renter cannot cancel another renter\'s booking (403)', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent, jordanAgent } = await twoRenters();
    const res = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
    expect(res.status).toBe(201);
    const cancel = await jordanAgent.post(`/api/bookings/${res.body.booking.id}/cancel`);
    expect(cancel.status).toBe(403);
    expect(bookingRow(db, res.body.booking.id).status).toBe('confirmed');
  });

  it('FR_11: a booking that has already started cannot be cancelled (400)', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent } = await twoRenters();
    const res = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
    expect(res.status).toBe(201);
    clock.advanceDays(1);
    clock.advanceHours(2); // now = tomorrow 10:00, the booking has started
    const cancel = await patAgent.post(`/api/bookings/${res.body.booking.id}/cancel`);
    expect(cancel.status).toBe(400);
    expect(bookingRow(db, res.body.booking.id).status).toBe('confirmed');
  });

  it('FR_11: cancelling an already-cancelled booking returns 400; an unknown booking returns 404', async () => {
    const { clock } = ctx;
    const { plane, patAgent } = await twoRenters();
    const res = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
    expect((await patAgent.post(`/api/bookings/${res.body.booking.id}/cancel`)).status).toBe(200);
    expect((await patAgent.post(`/api/bookings/${res.body.booking.id}/cancel`)).status).toBe(400);
    expect((await patAgent.post('/api/bookings/99999/cancel')).status).toBe(404);
  });
});

describe('FR_12 Add an available CFI to a booking', () => {
  it('FR_12: a renter can add a CFI who has no overlapping booking in that period', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent } = await twoRenters();
    const cfi = createCfi(db, clock, { name: 'Casey Instructor' });
    const res = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
    expect(res.status).toBe(201);
    const add = await patAgent.post(`/api/bookings/${res.body.booking.id}/cfi`).send({ cfiId: cfi.id });
    expect(add.status).toBe(200);
    expect(add.body.booking.cfiId).toBe(cfi.id);
    expect(bookingRow(db, res.body.booking.id).cfi_id).toBe(cfi.id);
  });

  it('FR_12: a CFI can also be chosen when the booking is created', async () => {
    const { db, clock } = ctx;
    const { plane, patAgent } = await twoRenters();
    const cfi = createCfi(db, clock);
    const res = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00'), cfiId: cfi.id });
    expect(res.status).toBe(201);
    expect(res.body.booking.cfiId).toBe(cfi.id);
  });

  it('FR_12: adding a CFI who is already booked at an overlapping time is rejected (409)', async () => {
    const { db, clock } = ctx;
    const { plane, pat, jordan, jordanAgent } = await twoRenters();
    const other = createAircraft(db, clock);
    const cfi = createCfi(db, clock);
    insertBooking(db, clock, { aircraftId: other.id, pilotId: pat.id, cfiId: cfi.id, start: slot(clock, 1, '11:00'), end: slot(clock, 1, '13:00') });
    const res = await book(jordanAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
    expect(res.status).toBe(201);
    const add = await jordanAgent.post(`/api/bookings/${res.body.booking.id}/cfi`).send({ cfiId: cfi.id });
    expect(add.status).toBe(409);
    expect(typeof add.body.error).toBe('string');
    expect(bookingRow(db, res.body.booking.id).cfi_id).toBeNull();
    // creating a booking with that busy CFI is rejected as well, and nothing is stored
    const direct = await book(jordanAgent, { aircraftId: plane.id, start: slot(clock, 1, '12:00'), end: slot(clock, 1, '13:00'), cfiId: cfi.id });
    expect(direct.status).toBe(409);
    expect(bookingsFor(db, plane.id).filter((b) => b.pilot_id === jordan.id)).toHaveLength(1);
  });

  it('FR_12: a CFI whose other booking only touches end-to-start is available', async () => {
    const { db, clock } = ctx;
    const { plane, pat, jordanAgent } = await twoRenters();
    const other = createAircraft(db, clock);
    const cfi = createCfi(db, clock);
    insertBooking(db, clock, { aircraftId: other.id, pilotId: pat.id, cfiId: cfi.id, start: slot(clock, 1, '08:00'), end: slot(clock, 1, '10:00') });
    const res = await book(jordanAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00'), cfiId: cfi.id });
    expect(res.status).toBe(201);
  });

  it('FR_12: the CFI list for a period marks which CFIs are available', async () => {
    const { db, clock } = ctx;
    const { pat, patAgent } = await twoRenters();
    const other = createAircraft(db, clock);
    const free = createCfi(db, clock, { name: 'Free CFI' });
    const busy = createCfi(db, clock, { name: 'Busy CFI' });
    insertBooking(db, clock, { aircraftId: other.id, pilotId: pat.id, cfiId: busy.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '11:00') });
    const res = await patAgent.get(`/api/cfis?start=${slot(clock, 1, '10:30')}&end=${slot(clock, 1, '12:00')}`);
    expect(res.status).toBe(200);
    const byId = Object.fromEntries(res.body.cfis.map((c) => [c.id, c]));
    expect(byId[free.id]).toMatchObject({ name: 'Free CFI', available: true });
    expect(byId[busy.id]).toMatchObject({ name: 'Busy CFI', available: false });
  });

  it('FR_12: adding a user who is not a CFI returns 400; adding a CFI to someone else\'s booking returns 403', async () => {
    const { db, clock } = ctx;
    const { plane, jordan, patAgent, jordanAgent } = await twoRenters();
    const cfi = createCfi(db, clock);
    const res = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
    expect((await patAgent.post(`/api/bookings/${res.body.booking.id}/cfi`).send({ cfiId: jordan.id })).status).toBe(400);
    expect((await jordanAgent.post(`/api/bookings/${res.body.booking.id}/cfi`).send({ cfiId: cfi.id })).status).toBe(403);
    expect(bookingRow(db, res.body.booking.id).cfi_id).toBeNull();
  });

  it('FR_12: the CFI can see the booking in their own bookings list', async () => {
    const { app, db, clock } = ctx;
    const { plane, patAgent } = await twoRenters();
    const cfi = createCfi(db, clock);
    const res = await book(patAgent, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
    expect((await patAgent.post(`/api/bookings/${res.body.booking.id}/cfi`).send({ cfiId: cfi.id })).status).toBe(200);
    const cfiAgent = await loginAs(app, cfi);
    const mine = await cfiAgent.get('/api/bookings/mine');
    expect(mine.status).toBe(200);
    const found = mine.body.bookings.find((b) => b.id === res.body.booking.id);
    expect(found).toMatchObject({ aircraftId: plane.id, cfiId: cfi.id, myRole: 'cfi', status: 'confirmed' });
  });
});
