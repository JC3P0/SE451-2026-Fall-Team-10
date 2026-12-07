// Administration and Billing: FR_25, FR_26
import { beforeEach, describe, expect, it } from 'vitest';
import {
  makeApp, createAdmin, createMechanic, createCfi, createRenter, createAircraft, insertBooking,
  bookingRow, loginAs, book, expectBlocked,
} from './helpers/fixtures.js';
import { dateFromNow, slot } from './helpers/time.js';

let ctx;
beforeEach(() => {
  ctx = makeApp(); // now = Monday 2027-02-01 08:00 local
});

const fullAircraft = (clock, o = {}) => ({
  tailNumber: 'N24680',
  makeModel: 'Cessna 182T',
  hourlyRate: 210,
  seats: 4,
  usefulLoadLb: 1110,
  usableFuelGal: 87,
  cruiseKtas: 145,
  avionics: 'Garmin G1000 NXi',
  requiredEndorsements: ['high_performance'],
  currentHobbs: 2500.0,
  last100HourHobbs: 2480.0,
  annualDue: dateFromNow(clock, 200),
  eltDue: dateFromNow(clock, 150),
  transponderDue: dateFromNow(clock, 400),
  pitotStaticDue: dateFromNow(clock, 400),
  ...o,
});

describe('FR_25 Administrator manages aircraft listings and hourly rates', () => {
  it('FR_25: an Administrator can add an aircraft and it appears in the fleet with its details', async () => {
    const { app, db, clock } = ctx;
    const admin = await loginAs(app, createAdmin(db, clock));
    const res = await admin.post('/api/aircraft').send(fullAircraft(clock));
    expect(res.status).toBe(201);
    const a = res.body.aircraft;
    expect(a).toMatchObject({ tailNumber: 'N24680', makeModel: 'Cessna 182T', hourlyRate: 210, status: 'Airworthy', requiredEndorsements: ['high_performance'] });
    expect(a.specs).toEqual({ seats: 4, usefulLoadLb: 1110, usableFuelGal: 87, cruiseKtas: 145, avionics: 'Garmin G1000 NXi' });
    const renter = await loginAs(app, createRenter(db, clock));
    const fleet = await renter.get('/api/aircraft');
    expect(fleet.body.aircraft.map((x) => x.tailNumber)).toEqual(['N24680']);
  });

  it('FR_25: an Administrator can edit an aircraft, including its hourly rate and required endorsements', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N12345', hourlyRate: 150, requiredEndorsements: [] });
    const admin = await loginAs(app, createAdmin(db, clock));
    const res = await admin.put(`/api/aircraft/${plane.id}`).send({ hourlyRate: 175.5, requiredEndorsements: ['tailwheel'], avionics: 'Steam gauges', makeModel: 'Cessna 172N' });
    expect(res.status).toBe(200);
    expect(res.body.aircraft).toMatchObject({ id: plane.id, hourlyRate: 175.5, requiredEndorsements: ['tailwheel'], makeModel: 'Cessna 172N' });
    expect(res.body.aircraft.specs.avionics).toBe('Steam gauges');
    const again = await admin.get(`/api/aircraft/${plane.id}`);
    expect(again.body.aircraft.hourlyRate).toBe(175.5);
  });

  it('FR_25: a newly required endorsement is enforced on the next booking', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { requiredEndorsements: [] });
    const admin = await loginAs(app, createAdmin(db, clock));
    expect((await admin.put(`/api/aircraft/${plane.id}`).send({ requiredEndorsements: ['complex'] })).status).toBe(200);
    const pilot = await loginAs(app, createRenter(db, clock));
    const res = await book(pilot, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });
    expectBlocked(res, { regulation: /^14 CFR 61\.31/, code: 'ENDORSEMENT' });
  });

  it('FR_25: an Administrator can remove an aircraft; it disappears from the fleet and cannot be booked', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N99999' });
    createAircraft(db, clock, { tailNumber: 'N12345' });
    const admin = await loginAs(app, createAdmin(db, clock));
    const del = await admin.delete(`/api/aircraft/${plane.id}`);
    expect([200, 204]).toContain(del.status);
    const fleet = await admin.get('/api/aircraft');
    expect(fleet.body.aircraft.map((x) => x.tailNumber)).toEqual(['N12345']);
    expect((await admin.get(`/api/aircraft/${plane.id}`)).status).toBe(404);
    const pilot = await loginAs(app, createRenter(db, clock));
    expect((await book(pilot, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') })).status).toBe(404);
  });

  it('FR_25: an aircraft with future bookings cannot be removed (409) until they are cancelled', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    const pilot = createRenter(db, clock);
    insertBooking(db, clock, { aircraftId: plane.id, pilotId: pilot.id, start: slot(clock, 3, '10:00'), end: slot(clock, 3, '12:00') });
    const admin = await loginAs(app, createAdmin(db, clock));
    const del = await admin.delete(`/api/aircraft/${plane.id}`);
    expect(del.status).toBe(409);
    expect(typeof del.body.error).toBe('string');
    expect((await admin.get(`/api/aircraft/${plane.id}`)).status).toBe(200);
  });

  it('FR_25: invalid aircraft data returns 400; a duplicate tail number returns 409', async () => {
    const { app, db, clock } = ctx;
    createAircraft(db, clock, { tailNumber: 'N12345' });
    const admin = await loginAs(app, createAdmin(db, clock));
    const bad = [
      fullAircraft(clock, { tailNumber: '' }),
      fullAircraft(clock, { makeModel: undefined }),
      fullAircraft(clock, { hourlyRate: -10 }),
      fullAircraft(clock, { hourlyRate: 'cheap' }),
      fullAircraft(clock, { requiredEndorsements: ['seaplane'] }),
      fullAircraft(clock, { annualDue: '31/12/2027' }),
    ];
    for (const body of bad) {
      const res = await admin.post('/api/aircraft').send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect((await admin.post('/api/aircraft').send(fullAircraft(clock, { tailNumber: 'n12345' }))).status).toBe(409);
    expect(db.prepare('SELECT COUNT(*) AS n FROM aircraft').get().n).toBe(1);
  });

  it('FR_25: an aircraft added without inspection data is Grounded until inspections are recorded', async () => {
    const { app, db, clock } = ctx;
    const admin = await loginAs(app, createAdmin(db, clock));
    const res = await admin.post('/api/aircraft').send({ tailNumber: 'N10101', makeModel: 'Cessna 150', hourlyRate: 110 });
    expect(res.status).toBe(201);
    expect(res.body.aircraft.status).toBe('Grounded');
  });

  const NON_ADMINS = [
    ['Renter Pilot', createRenter],
    ['CFI', createCfi],
    ['Mechanic', createMechanic],
  ];
  for (const [label, make] of NON_ADMINS) {
    it(`FR_25: a ${label} cannot add, edit or remove aircraft (403)`, async () => {
      const { app, db, clock } = ctx;
      const plane = createAircraft(db, clock, { hourlyRate: 150 });
      const agent = await loginAs(app, make(db, clock));
      expect((await agent.post('/api/aircraft').send(fullAircraft(clock))).status).toBe(403);
      expect((await agent.put(`/api/aircraft/${plane.id}`).send({ hourlyRate: 1 })).status).toBe(403);
      expect((await agent.delete(`/api/aircraft/${plane.id}`)).status).toBe(403);
      const row = db.prepare('SELECT COUNT(*) AS n, MAX(hourly_rate_cents) AS rate, MAX(removed_at) AS removed FROM aircraft').get();
      expect(row).toEqual({ n: 1, rate: 15000, removed: null });
    });
  }
});

describe('FR_26 Rental charge = Hobbs hours x hourly rate', () => {
  async function closeFlight({ startHobbs, endHobbs, rate }) {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { currentHobbs: startHobbs, last100HourHobbs: startHobbs - 10, hourlyRate: rate });
    const pilot = createRenter(db, clock);
    const id = insertBooking(db, clock, { aircraftId: plane.id, pilotId: pilot.id, start: slot(clock, -1, '10:00'), end: slot(clock, -1, '12:00') });
    const agent = await loginAs(app, pilot);
    const res = await agent.post(`/api/bookings/${id}/close`).send({ endingHobbs: endHobbs });
    return { res, id, agent, plane };
  }

  it('FR_26: closing with start Hobbs 1200.0, end Hobbs 1201.5 and rate $165/hr stores a charge of $247.50', async () => {
    const { db } = ctx;
    const { res, id, agent } = await closeFlight({ startHobbs: 1200.0, endHobbs: 1201.5, rate: 165 });
    expect(res.status).toBe(200);
    expect(res.body.booking.charge).toBe(247.5);
    expect(res.body.booking.hourlyRate).toBe(165);
    expect(bookingRow(db, id).charge_cents).toBe(24750);
    const again = await agent.get(`/api/bookings/${id}`);
    expect(again.body.booking).toMatchObject({ status: 'closed', charge: 247.5 });
  });

  it('FR_26: the charge is rounded to the nearest cent (1.3 h x $155 = $201.50)', async () => {
    const { db } = ctx;
    const { res, id } = await closeFlight({ startHobbs: 1233.4, endHobbs: 1234.7, rate: 155 });
    expect(res.status).toBe(200);
    expect(res.body.booking.charge).toBe(201.5);
    expect(bookingRow(db, id).charge_cents).toBe(20150);
  });

  it("FR_26: the charge uses the aircraft's hourly rate at the time the booking is closed", async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { currentHobbs: 500, last100HourHobbs: 450, hourlyRate: 100 });
    const pilot = createRenter(db, clock);
    const id = insertBooking(db, clock, { aircraftId: plane.id, pilotId: pilot.id, start: slot(clock, -1, '10:00'), end: slot(clock, -1, '12:00') });
    const admin = await loginAs(app, createAdmin(db, clock));
    expect((await admin.put(`/api/aircraft/${plane.id}`).send({ hourlyRate: 120 })).status).toBe(200);
    const agent = await loginAs(app, pilot);
    const res = await agent.post(`/api/bookings/${id}/close`).send({ endingHobbs: 502 });
    expect(res.status).toBe(200);
    expect(res.body.booking.charge).toBe(240);
  });
});
