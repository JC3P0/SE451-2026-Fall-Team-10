// Aircraft Airworthiness (14 CFR Part 91): FR_19, FR_20, FR_21, FR_22, FR_23, FR_24
import { beforeEach, describe, expect, it } from 'vitest';
import {
  makeApp, createAdmin, createMechanic, createCfi, createRenter, createAircraft, insertBooking,
  bookingRow, bookingsFor, outbox, loginAs, book, expectBlocked,
} from './helpers/fixtures.js';
import { dateFromNow, slot } from './helpers/time.js';

let ctx;
beforeEach(() => {
  ctx = makeApp(); // now = Monday 2027-02-01 08:00 local
});

const tomorrow = (clock) => ({ start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
const aircraftOf = async (agent, id) => (await agent.get(`/api/aircraft/${id}`)).body.aircraft;

describe('FR_19 Only a Mechanic grounds an aircraft or returns it to service', () => {
  it('FR_19: a Mechanic can ground an aircraft and return it to service', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N12345' });
    const mech = await loginAs(app, createMechanic(db, clock));
    const g = await mech.post(`/api/aircraft/${plane.id}/ground`).send({ reason: 'Left magneto rough' });
    expect(g.status).toBe(200);
    expect(g.body.aircraft).toMatchObject({ id: plane.id, status: 'Grounded' });
    expect(g.body.aircraft.statusReason).toMatch(/magneto/i);
    expect((await aircraftOf(mech, plane.id)).status).toBe('Grounded');

    const r = await mech.post(`/api/aircraft/${plane.id}/return-to-service`).send({});
    expect(r.status).toBe(200);
    expect(r.body.aircraft.status).toBe('Airworthy');
    expect((await aircraftOf(mech, plane.id)).status).toBe('Airworthy');
  });

  it('FR_19: grounding requires a reason (400)', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    const mech = await loginAs(app, createMechanic(db, clock));
    const res = await mech.post(`/api/aircraft/${plane.id}/ground`).send({ reason: '' });
    expect(res.status).toBe(400);
  });

  const OTHERS = [
    ['Renter Pilot', createRenter],
    ['CFI', createCfi],
    ['Administrator', createAdmin],
  ];
  for (const [label, make] of OTHERS) {
    it(`FR_19: a ${label} cannot ground an aircraft or return it to service (403)`, async () => {
      const { app, db, clock } = ctx;
      const plane = createAircraft(db, clock);
      const grounded = createAircraft(db, clock, { grounded: true });
      const agent = await loginAs(app, make(db, clock));
      expect((await agent.post(`/api/aircraft/${plane.id}/ground`).send({ reason: 'Because' })).status).toBe(403);
      expect((await agent.post(`/api/aircraft/${grounded.id}/return-to-service`).send({})).status).toBe(403);
      const rows = db.prepare('SELECT id, grounded FROM aircraft ORDER BY id').all();
      expect(rows).toEqual([{ id: plane.id, grounded: 0 }, { id: grounded.id, grounded: 1 }]);
    });
  }

  it('FR_19 / QR_01: a grounded aircraft cannot be booked (blocked, 14 CFR 91.409)', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N55555' });
    const mech = await loginAs(app, createMechanic(db, clock));
    expect((await mech.post(`/api/aircraft/${plane.id}/ground`).send({ reason: 'Squawk: left mag rough' })).status).toBe(200);
    const pilot = await loginAs(app, createRenter(db, clock));
    const res = await book(pilot, { aircraftId: plane.id, ...tomorrow(clock) });
    expectBlocked(res, { regulation: /^14 CFR 91\.409/, code: 'GROUNDED' });
    expect(bookingsFor(db, plane.id)).toHaveLength(0);
    const hold = await pilot.post('/api/holds').send({ aircraftId: plane.id, ...tomorrow(clock) });
    expect([409, 422]).toContain(hold.status);
  });

  it('FR_19: an aircraft returned to service can be booked again', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { grounded: true });
    const mech = await loginAs(app, createMechanic(db, clock));
    expect((await mech.post(`/api/aircraft/${plane.id}/return-to-service`).send({})).status).toBe(200);
    const pilot = await loginAs(app, createRenter(db, clock));
    expect((await book(pilot, { aircraftId: plane.id, ...tomorrow(clock) })).status).toBe(201);
  });
});

describe('FR_20 Automatic grounding when an inspection comes due', () => {
  it('FR_20: when the clock passes the annual due date the aircraft shows Grounded and cannot be booked, with no human action', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N77001', annualDue: dateFromNow(clock, 2) });
    const pilot = await loginAs(app, createRenter(db, clock));

    clock.advanceDays(2);
    clock.advanceHours(15); // due date, 23:00: still valid through the end of the day
    expect((await aircraftOf(pilot, plane.id)).status).toBe('Airworthy');

    clock.advanceHours(1);
    clock.advanceMinutes(30); // next day 00:30: annual has passed
    const a = await aircraftOf(pilot, plane.id);
    expect(a.status).toBe('Grounded');
    expect(a.statusReason).toMatch(/annual/i);
    expect(a.maintenance.annual.status).toBe('Overdue');
    const res = await book(pilot, { aircraftId: plane.id, ...tomorrow(clock) });
    expectBlocked(res, { regulation: /^14 CFR 91\.409/, code: 'ANNUAL_OVERDUE' });
  });

  it('FR_20: a booking for a flight after the annual due date is blocked even while the aircraft is airworthy today', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { annualDue: dateFromNow(clock, 2) });
    const pilot = await loginAs(app, createRenter(db, clock));
    expect((await book(pilot, { aircraftId: plane.id, start: slot(clock, 2, '10:00'), end: slot(clock, 2, '12:00') })).status).toBe(201);
    const res = await book(pilot, { aircraftId: plane.id, start: slot(clock, 3, '10:00'), end: slot(clock, 3, '12:00') });
    expectBlocked(res, { regulation: /^14 CFR 91\.409/, code: 'ANNUAL_OVERDUE' });
  });

  it('FR_20: when current Hobbs minus last 100-hour Hobbs reaches 100 the aircraft is grounded automatically', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N11223', currentHobbs: 1049.0, last100HourHobbs: 950.0 });
    const jordan = createRenter(db, clock);
    const past = insertBooking(db, clock, { aircraftId: plane.id, pilotId: jordan.id, start: slot(clock, -1, '10:00'), end: slot(clock, -1, '12:00') });
    const jordanAgent = await loginAs(app, jordan);
    expect((await aircraftOf(jordanAgent, plane.id)).status).toBe('Airworthy');

    const close = await jordanAgent.post(`/api/bookings/${past}/close`).send({ endingHobbs: 1050.2 });
    expect(close.status).toBe(200);
    const a = await aircraftOf(jordanAgent, plane.id);
    expect(a.status).toBe('Grounded');
    expect(a.statusReason).toMatch(/100-hour/i);
    expect(a.maintenance.hundredHour.hoursRemaining).toBeLessThanOrEqual(0);

    const res = await book(jordanAgent, { aircraftId: plane.id, ...tomorrow(clock) });
    expectBlocked(res, { regulation: /^14 CFR 91\.409/, code: 'HUNDRED_HOUR_OVERDUE' });
  });

  it('FR_20: exactly 100.0 hours since the last 100-hour inspection is already "reached"', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { currentHobbs: 1050.0, last100HourHobbs: 950.0 });
    const pilot = await loginAs(app, createRenter(db, clock));
    expect((await aircraftOf(pilot, plane.id)).status).toBe('Grounded');
  });

  it('FR_20: returning to service does not override an overdue inspection; recording the new inspection does', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { annualDue: dateFromNow(clock, -1) });
    const mech = await loginAs(app, createMechanic(db, clock));
    await mech.post(`/api/aircraft/${plane.id}/return-to-service`).send({});
    expect((await aircraftOf(mech, plane.id)).status).toBe('Grounded');
    const upd = await mech.put(`/api/aircraft/${plane.id}/maintenance`).send({ annualDue: dateFromNow(clock, 364) });
    expect(upd.status).toBe(200);
    expect((await aircraftOf(mech, plane.id)).status).toBe('Airworthy');
  });
});

describe('FR_21 Ending Hobbs is required to close a booking', () => {
  async function pastFlight(o = {}) {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { currentHobbs: 1200.0, last100HourHobbs: 1150.0, hourlyRate: 165, ...o });
    const jordan = createRenter(db, clock, { name: 'Jordan Pilot' });
    const bookingId = insertBooking(db, clock, { aircraftId: plane.id, pilotId: jordan.id, start: slot(clock, -1, '10:00'), end: slot(clock, -1, '12:00') });
    return { plane, jordan, bookingId, agent: await loginAs(app, jordan) };
  }

  it('FR_21: closing a booking without an ending Hobbs returns 400', async () => {
    const { db } = ctx;
    const { plane, bookingId, agent } = await pastFlight();
    for (const body of [{}, { endingHobbs: null }, { endingHobbs: '' }, { endingHobbs: 'abc' }, { endingHobbs: -5 }]) {
      const res = await agent.post(`/api/bookings/${bookingId}/close`).send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(typeof res.body.error).toBe('string');
    }
    expect(bookingRow(db, bookingId).status).toBe('confirmed');
    expect(db.prepare('SELECT current_hobbs FROM aircraft WHERE id = ?').get(plane.id).current_hobbs).toBe(1200.0);
  });

  it("FR_21: an ending Hobbs below the aircraft's current Hobbs returns 400 (a Hobbs meter never counts down)", async () => {
    const { db } = ctx;
    const { plane, bookingId, agent } = await pastFlight();
    const res = await agent.post(`/api/bookings/${bookingId}/close`).send({ endingHobbs: 1199.9 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/1200/);
    expect(bookingRow(db, bookingId).status).toBe('confirmed');
    expect(db.prepare('SELECT current_hobbs FROM aircraft WHERE id = ?').get(plane.id).current_hobbs).toBe(1200.0);
  });

  it("FR_21: closing with a valid ending Hobbs closes the booking and updates the aircraft's current Hobbs", async () => {
    const { db } = ctx;
    const { plane, bookingId, agent } = await pastFlight();
    const res = await agent.post(`/api/bookings/${bookingId}/close`).send({ endingHobbs: 1201.5 });
    expect(res.status).toBe(200);
    expect(res.body.booking).toMatchObject({ id: bookingId, status: 'closed' });
    expect(res.body.booking.startHobbs).toBeCloseTo(1200.0, 1);
    expect(res.body.booking.endHobbs).toBeCloseTo(1201.5, 1);
    expect(res.body.booking.hobbsHours).toBeCloseTo(1.5, 1);
    expect(bookingRow(db, bookingId).status).toBe('closed');
    expect((await aircraftOf(agent, plane.id)).currentHobbs).toBeCloseTo(1201.5, 1);
  });

  it('FR_21: an ending Hobbs equal to the current Hobbs is accepted (0.0 hours)', async () => {
    const { bookingId, agent } = await pastFlight();
    const res = await agent.post(`/api/bookings/${bookingId}/close`).send({ endingHobbs: 1200.0 });
    expect(res.status).toBe(200);
    expect(res.body.booking.hobbsHours).toBeCloseTo(0, 5);
  });

  it('FR_21: only the booking\'s pilot can close it (403); a booking that has not started cannot be closed (400); closing twice returns 400', async () => {
    const { app, db, clock } = ctx;
    const { plane, jordan, bookingId, agent } = await pastFlight();
    const other = await loginAs(app, createRenter(db, clock));
    expect((await other.post(`/api/bookings/${bookingId}/close`).send({ endingHobbs: 1201 })).status).toBe(403);

    const future = insertBooking(db, clock, { aircraftId: plane.id, pilotId: jordan.id, ...tomorrow(clock) });
    expect((await agent.post(`/api/bookings/${future}/close`).send({ endingHobbs: 1201 })).status).toBe(400);

    expect((await agent.post(`/api/bookings/${bookingId}/close`).send({ endingHobbs: 1201 })).status).toBe(200);
    expect((await agent.post(`/api/bookings/${bookingId}/close`).send({ endingHobbs: 1202 })).status).toBe(400);
  });
});

// Bug B-1 (Phase 4, DECISIONS.md D-111): flights on one aircraft closed out of order.
describe('FR_21 / FR_26 Flights on one aircraft closed out of order (bug B-1)', () => {
  // Yesterday Jordan flew 1000.0 -> 1001.5 (09:00-10:00) and Pat flew 1001.5 -> 1003.0
  // (11:00-12:00). Neither has closed the booking yet; the aircraft still shows 1000.0.
  async function twoOpenFlights() {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { currentHobbs: 1000.0, last100HourHobbs: 950.0, hourlyRate: 100 });
    const jordan = createRenter(db, clock, { name: 'Jordan Pilot' });
    const pat = createRenter(db, clock, { name: 'Pat Pilot' });
    const jordanId = insertBooking(db, clock, { aircraftId: plane.id, pilotId: jordan.id, start: slot(clock, -1, '09:00'), end: slot(clock, -1, '10:00') });
    const patId = insertBooking(db, clock, { aircraftId: plane.id, pilotId: pat.id, start: slot(clock, -1, '11:00'), end: slot(clock, -1, '12:00') });
    return { plane, jordanId, patId, jordanAgent: await loginAs(app, jordan), patAgent: await loginAs(app, pat) };
  }

  it('FR_21 / FR_26: two flights closed out of order: each renter enters their true Hobbs readings and is charged only for their own hours', async () => {
    const { plane, jordanId, patId, jordanAgent, patAgent } = await twoOpenFlights();

    const pat = await patAgent.post(`/api/bookings/${patId}/close`).send({ startingHobbs: 1001.5, endingHobbs: 1003.0 });
    expect(pat.status).toBe(200);
    expect(pat.body.booking.startHobbs).toBeCloseTo(1001.5, 1);
    expect(pat.body.booking.endHobbs).toBeCloseTo(1003.0, 1);
    expect(pat.body.booking.hobbsHours).toBeCloseTo(1.5, 5);
    expect(pat.body.booking.charge).toBe(150);

    const jordan = await jordanAgent.post(`/api/bookings/${jordanId}/close`).send({ startingHobbs: 1000.0, endingHobbs: 1001.5 });
    expect(jordan.status).toBe(200);
    expect(jordan.body.booking.startHobbs).toBeCloseTo(1000.0, 1);
    expect(jordan.body.booking.endHobbs).toBeCloseTo(1001.5, 1);
    expect(jordan.body.booking.hobbsHours).toBeCloseTo(1.5, 5);
    expect(jordan.body.booking.charge).toBe(150);

    // The meter shows the highest reading entered; it never counts down (DP8).
    expect((await aircraftOf(jordanAgent, plane.id)).currentHobbs).toBeCloseTo(1003.0, 1);
  });

  it("FR_26: while an earlier flight on the aircraft is still open, closing a later flight without its starting Hobbs is refused (400), so nobody is charged for another renter's hours", async () => {
    const { db } = ctx;
    const { plane, patId, patAgent } = await twoOpenFlights();
    const res = await patAgent.post(`/api/bookings/${patId}/close`).send({ endingHobbs: 1003.0 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/starting Hobbs/i);
    expect(bookingRow(db, patId).status).toBe('confirmed');
    expect(db.prepare('SELECT current_hobbs FROM aircraft WHERE id = ?').get(plane.id).current_hobbs).toBe(1000.0);
  });

  it('FR_21: readings that overlap a neighbouring closed flight, or a starting Hobbs above the ending Hobbs, are refused (400); true readings are accepted', async () => {
    const { db } = ctx;
    const { jordanId, patId, jordanAgent, patAgent } = await twoOpenFlights();
    expect((await patAgent.post(`/api/bookings/${patId}/close`).send({ startingHobbs: 1001.5, endingHobbs: 1003.0 })).status).toBe(200);

    // Jordan's flight was before Pat's, so it must end at or before Pat's starting Hobbs (1001.5).
    const tooLate = await jordanAgent.post(`/api/bookings/${jordanId}/close`).send({ startingHobbs: 1000.0, endingHobbs: 1002.0 });
    expect(tooLate.status).toBe(400);
    expect(tooLate.body.error).toMatch(/1001\.5/);
    const backwards = await jordanAgent.post(`/api/bookings/${jordanId}/close`).send({ startingHobbs: 1001.6, endingHobbs: 1001.5 });
    expect(backwards.status).toBe(400);
    const blankStart = await jordanAgent.post(`/api/bookings/${jordanId}/close`).send({ startingHobbs: 'abc', endingHobbs: 1001.5 });
    expect(blankStart.status).toBe(400);
    expect(bookingRow(db, jordanId).status).toBe('confirmed');

    const ok = await jordanAgent.post(`/api/bookings/${jordanId}/close`).send({ startingHobbs: 1000.0, endingHobbs: 1001.5 });
    expect(ok.status).toBe(200);
    expect(ok.body.booking.charge).toBe(150);
  });
});

describe('FR_22 Report a squawk', () => {
  it('FR_22: a renter can report a squawk and it appears as an open squawk on the aircraft detail', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    const jordan = createRenter(db, clock, { name: 'Jordan Pilot' });
    const agent = await loginAs(app, jordan);
    const res = await agent.post(`/api/aircraft/${plane.id}/squawks`).send({ description: 'Right landing light inoperative' });
    expect(res.status).toBe(201);
    expect(res.body.squawk).toMatchObject({ aircraftId: plane.id, description: 'Right landing light inoperative', status: 'Open', reportedById: jordan.id });
    expect(typeof res.body.message).toBe('string');

    const otherRenter = await loginAs(app, createRenter(db, clock));
    const a = await aircraftOf(otherRenter, plane.id);
    expect(a.openSquawks).toHaveLength(1);
    expect(a.openSquawks[0]).toMatchObject({ description: 'Right landing light inoperative', status: 'Open', reportedByName: 'Jordan Pilot' });
    expect(typeof a.openSquawks[0].reportedAt).toBe('string');
  });

  it('FR_22: an empty squawk description returns 400; an unknown aircraft returns 404', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    const agent = await loginAs(app, createRenter(db, clock));
    expect((await agent.post(`/api/aircraft/${plane.id}/squawks`).send({ description: '   ' })).status).toBe(400);
    expect((await agent.post('/api/aircraft/9999/squawks').send({ description: 'Flat tire' })).status).toBe(404);
  });

  it('FR_22: Mechanics see all open squawks across the fleet; renters cannot use the staff list (403)', async () => {
    const { app, db, clock } = ctx;
    const a = createAircraft(db, clock, { tailNumber: 'N12345' });
    const b = createAircraft(db, clock, { tailNumber: 'N67890' });
    const renter = await loginAs(app, createRenter(db, clock));
    await renter.post(`/api/aircraft/${a.id}/squawks`).send({ description: 'Mag drop 200 rpm' });
    await renter.post(`/api/aircraft/${b.id}/squawks`).send({ description: 'Cracked fairing' });
    const mech = await loginAs(app, createMechanic(db, clock));
    const list = await mech.get('/api/squawks');
    expect(list.status).toBe(200);
    expect(list.body.squawks.map((s) => s.tailNumber).sort()).toEqual(['N12345', 'N67890']);
    expect((await renter.get('/api/squawks')).status).toBe(403);
  });
});

describe('FR_23 Email the Mechanic when a squawk is reported', () => {
  it('FR_23: reporting a squawk writes an outbox email to every Mechanic (and nobody else)', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N12345' });
    const m1 = createMechanic(db, clock, { email: 'max@aero.test' });
    const m2 = createMechanic(db, clock, { email: 'mia@aero.test' });
    createAdmin(db, clock, { email: 'admin@aero.test' });
    const agent = await loginAs(app, createRenter(db, clock, { email: 'jordan@aero.test' }));
    const res = await agent.post(`/api/aircraft/${plane.id}/squawks`).send({ description: 'Left brake soft' });
    expect(res.status).toBe(201);
    const mails = outbox(db, 'FR_23');
    expect(mails.map((m) => m.to_email).sort()).toEqual(['max@aero.test', 'mia@aero.test']);
    expect(mails.map((m) => m.to_user_id).sort()).toEqual([m1.id, m2.id].sort());
    for (const m of mails) {
      expect(m.subject).toMatch(/N12345/);
      expect(m.body).toMatch(/Left brake soft/);
    }
  });
});

describe('FR_24 Notify renters with future bookings when an aircraft is grounded', () => {
  function bookingsAround(plane) {
    const { db, clock } = ctx;
    const future = createRenter(db, clock, { email: 'pat@aero.test' });
    const pastOnly = createRenter(db, clock, { email: 'jordan@aero.test' });
    const cancelled = createRenter(db, clock, { email: 'sam@aero.test' });
    insertBooking(db, clock, { aircraftId: plane.id, pilotId: future.id, start: slot(clock, 5, '10:00'), end: slot(clock, 5, '12:00') });
    insertBooking(db, clock, { aircraftId: plane.id, pilotId: pastOnly.id, start: slot(clock, -2, '10:00'), end: slot(clock, -2, '12:00'), status: 'closed' });
    insertBooking(db, clock, { aircraftId: plane.id, pilotId: cancelled.id, start: slot(clock, 6, '10:00'), end: slot(clock, 6, '12:00'), status: 'cancelled' });
    return { future, pastOnly, cancelled };
  }

  it('FR_24: manual grounding notifies every renter with a FUTURE booking and not renters with only past bookings', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N12345' });
    const second = createRenter(db, clock, { email: 'riley@aero.test' });
    insertBooking(db, clock, { aircraftId: plane.id, pilotId: second.id, start: slot(clock, 2, '14:00'), end: slot(clock, 2, '16:00') });
    bookingsAround(plane);
    const mech = await loginAs(app, createMechanic(db, clock));
    const res = await mech.post(`/api/aircraft/${plane.id}/ground`).send({ reason: 'Oil leak' });
    expect(res.status).toBe(200);
    const mails = outbox(db, 'FR_24');
    expect(mails.map((m) => m.to_email).sort()).toEqual(['pat@aero.test', 'riley@aero.test']);
    for (const m of mails) {
      expect(m.subject).toMatch(/N12345/);
      expect(m.subject).toMatch(/grounded/i);
    }
  });

  it('FR_24: automatic grounding (annual passed) notifies renters with future bookings exactly once', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N77001', annualDue: dateFromNow(clock, 2) });
    bookingsAround(plane);
    clock.advanceDays(3);
    app.locals.runDailyJobs();
    app.locals.runDailyJobs();
    const mails = outbox(db, 'FR_24');
    expect(mails.map((m) => m.to_email)).toEqual(['pat@aero.test']);
    expect(mails[0].subject).toMatch(/N77001/);
  });

  it('FR_24: automatic grounding after a flight reaches the 100-hour limit notifies renters with future bookings exactly once', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N11223', currentHobbs: 1049.0, last100HourHobbs: 950.0 });
    const { pastOnly } = bookingsAround(plane);
    const flown = insertBooking(db, clock, { aircraftId: plane.id, pilotId: pastOnly.id, start: slot(clock, -1, '10:00'), end: slot(clock, -1, '12:00') });
    const agent = await loginAs(app, pastOnly);
    expect((await agent.post(`/api/bookings/${flown}/close`).send({ endingHobbs: 1050.5 })).status).toBe(200);
    app.locals.runDailyJobs();
    const mails = outbox(db, 'FR_24');
    expect(mails.map((m) => m.to_email)).toEqual(['pat@aero.test']);
  });

  it('FR_24: future bookings are kept (not cancelled) when the aircraft is grounded', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    bookingsAround(plane);
    const mech = await loginAs(app, createMechanic(db, clock));
    expect((await mech.post(`/api/aircraft/${plane.id}/ground`).send({ reason: 'Prop nick' })).status).toBe(200);
    expect(bookingsFor(db, plane.id, 'confirmed')).toHaveLength(1);
  });
});
