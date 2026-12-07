// Fleet and Aircraft Information: FR_03, FR_04, FR_05, FR_06
import { beforeEach, describe, expect, it } from 'vitest';
import {
  makeApp, createAdmin, createMechanic, createCfi, createRenter, createAircraft,
  insertLogbookPage, loginAs, pngBuffer, exeBuffer,
} from './helpers/fixtures.js';
import { dateFromNow } from './helpers/time.js';

let ctx;
beforeEach(() => {
  ctx = makeApp();
});

describe('FR_03 Fleet list', () => {
  it('FR_03: fleet list returns every aircraft with tail number, make/model, hourly rate and airworthiness status', async () => {
    const { app, db, clock } = ctx;
    const a = createAircraft(db, clock, { tailNumber: 'N12345', makeModel: 'Cessna 172S', hourlyRate: 150 });
    const b = createAircraft(db, clock, { tailNumber: 'N67890', makeModel: 'Piper PA-28-181', hourlyRate: 165 });
    const c = createAircraft(db, clock, { tailNumber: 'N24680', makeModel: 'Cessna 182T', hourlyRate: 210.5 });
    const renter = await loginAs(app, createRenter(db, clock));
    const res = await renter.get('/api/aircraft');
    expect(res.status).toBe(200);
    expect(res.body.aircraft).toHaveLength(3);
    const byTail = Object.fromEntries(res.body.aircraft.map((x) => [x.tailNumber, x]));
    expect(byTail.N12345).toMatchObject({ id: a.id, makeModel: 'Cessna 172S', hourlyRate: 150, status: 'Airworthy' });
    expect(byTail.N67890).toMatchObject({ id: b.id, makeModel: 'Piper PA-28-181', hourlyRate: 165, status: 'Airworthy' });
    expect(byTail.N24680).toMatchObject({ id: c.id, makeModel: 'Cessna 182T', hourlyRate: 210.5, status: 'Airworthy' });
  });

  it('FR_03: every role can see the fleet list', async () => {
    const { app, db, clock } = ctx;
    createAircraft(db, clock);
    for (const u of [createRenter(db, clock), createCfi(db, clock), createMechanic(db, clock), createAdmin(db, clock)]) {
      const agent = await loginAs(app, u);
      const res = await agent.get('/api/aircraft');
      expect(res.status, u.role).toBe(200);
      expect(res.body.aircraft).toHaveLength(1);
    }
  });

  it('FR_03: a grounded aircraft shows status "Grounded" and an airworthy one shows "Airworthy"', async () => {
    const { app, db, clock } = ctx;
    createAircraft(db, clock, { tailNumber: 'N55555', grounded: true });
    createAircraft(db, clock, { tailNumber: 'N12345' });
    const renter = await loginAs(app, createRenter(db, clock));
    const res = await renter.get('/api/aircraft');
    expect(res.status).toBe(200);
    const byTail = Object.fromEntries(res.body.aircraft.map((x) => [x.tailNumber, x]));
    expect(byTail.N55555.status).toBe('Grounded');
    expect(typeof byTail.N55555.statusReason).toBe('string');
    expect(byTail.N55555.statusReason.length).toBeGreaterThan(0);
    expect(byTail.N12345.status).toBe('Airworthy');
  });

  it('FR_03: an aircraft whose annual inspection is overdue is listed as "Grounded"', async () => {
    const { app, db, clock } = ctx;
    createAircraft(db, clock, { tailNumber: 'N77001', annualDue: dateFromNow(clock, -1) });
    const renter = await loginAs(app, createRenter(db, clock));
    const res = await renter.get('/api/aircraft');
    expect(res.status).toBe(200);
    expect(res.body.aircraft[0].status).toBe('Grounded');
  });
});

describe('FR_04 Aircraft specifications', () => {
  it('FR_04: aircraft detail returns seats, useful load, usable fuel, cruise speed, avionics and required endorsements on one page', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, {
      tailNumber: 'N24680', makeModel: 'Cessna 182T', hourlyRate: 210, seats: 4, usefulLoadLb: 1110,
      usableFuelGal: 87, cruiseKtas: 145, avionics: 'Garmin G1000 NXi', requiredEndorsements: ['high_performance', 'complex'],
    });
    const renter = await loginAs(app, createRenter(db, clock));
    const res = await renter.get(`/api/aircraft/${plane.id}`);
    expect(res.status).toBe(200);
    const a = res.body.aircraft;
    expect(a).toMatchObject({ id: plane.id, tailNumber: 'N24680', makeModel: 'Cessna 182T', hourlyRate: 210, status: 'Airworthy' });
    expect(a.specs).toEqual({ seats: 4, usefulLoadLb: 1110, usableFuelGal: 87, cruiseKtas: 145, avionics: 'Garmin G1000 NXi' });
    expect([...a.requiredEndorsements].sort()).toEqual(['complex', 'high_performance']);
    // Detail combines specs, maintenance summary and open squawks on one page (FR_04, FR_05, FR_22).
    expect(a.maintenance).toBeTypeOf('object');
    expect(Array.isArray(a.openSquawks)).toBe(true);
  });

  it('FR_04: an aircraft with no required endorsements returns an empty list', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { requiredEndorsements: [] });
    const renter = await loginAs(app, createRenter(db, clock));
    const res = await renter.get(`/api/aircraft/${plane.id}`);
    expect(res.status).toBe(200);
    expect(res.body.aircraft.requiredEndorsements).toEqual([]);
  });

  it('FR_04: an unknown aircraft id returns 404', async () => {
    const { app, db, clock } = ctx;
    const renter = await loginAs(app, createRenter(db, clock));
    const res = await renter.get('/api/aircraft/9999');
    expect(res.status).toBe(404);
  });
});

describe('FR_05 Maintenance summary', () => {
  it('FR_05: a renter sees annual, 100-hour (hours remaining), ELT, transponder and pitot-static due dates', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, {
      currentHobbs: 1000.0,
      last100HourHobbs: 950.0,
      annualDue: dateFromNow(clock, 300),
      eltDue: dateFromNow(clock, 200),
      transponderDue: dateFromNow(clock, 250),
      pitotStaticDue: dateFromNow(clock, 260),
    });
    const renter = await loginAs(app, createRenter(db, clock));
    const res = await renter.get(`/api/aircraft/${plane.id}`);
    expect(res.status).toBe(200);
    const m = res.body.aircraft.maintenance;
    expect(m.annual).toMatchObject({ dueDate: dateFromNow(clock, 300), daysRemaining: 300, status: 'OK' });
    expect(m.hundredHour).toMatchObject({ status: 'OK' });
    expect(m.hundredHour.lastHobbs).toBeCloseTo(950.0, 1);
    expect(m.hundredHour.dueHobbs).toBeCloseTo(1050.0, 1);
    expect(m.hundredHour.hoursRemaining).toBeCloseTo(50.0, 1);
    expect(m.elt).toMatchObject({ dueDate: dateFromNow(clock, 200), daysRemaining: 200, status: 'OK' });
    expect(m.transponder).toMatchObject({ dueDate: dateFromNow(clock, 250), daysRemaining: 250, status: 'OK' });
    expect(m.pitotStatic).toMatchObject({ dueDate: dateFromNow(clock, 260), daysRemaining: 260, status: 'OK' });
    expect(res.body.aircraft.currentHobbs).toBeCloseTo(1000.0, 1);
  });

  it('FR_05: items within 30 days or 10 hours show "Due soon"; passed items show "Overdue"', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, {
      currentHobbs: 1045.0,
      last100HourHobbs: 950.0, // 5.0 hours remaining
      annualDue: dateFromNow(clock, 10),
      eltDue: dateFromNow(clock, -3),
      transponderDue: dateFromNow(clock, 31),
    });
    const renter = await loginAs(app, createRenter(db, clock));
    const res = await renter.get(`/api/aircraft/${plane.id}`);
    expect(res.status).toBe(200);
    const m = res.body.aircraft.maintenance;
    expect(m.annual.status).toBe('Due soon');
    expect(m.hundredHour.hoursRemaining).toBeCloseTo(5.0, 1);
    expect(m.hundredHour.status).toBe('Due soon');
    expect(m.elt.status).toBe('Overdue');
    expect(m.elt.daysRemaining).toBe(-3);
    expect(m.transponder.status).toBe('OK');
  });

  it('FR_05: a Mechanic can update inspection due dates and the last 100-hour Hobbs time', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { currentHobbs: 1000, last100HourHobbs: 950 });
    const mech = await loginAs(app, createMechanic(db, clock));
    const body = {
      annualDue: dateFromNow(clock, 365),
      eltDue: dateFromNow(clock, 100),
      transponderDue: dateFromNow(clock, 700),
      pitotStaticDue: dateFromNow(clock, 710),
      last100HourHobbs: 1000.0,
    };
    const res = await mech.put(`/api/aircraft/${plane.id}/maintenance`).send(body);
    expect(res.status).toBe(200);
    const m = res.body.aircraft.maintenance;
    expect(m.annual.dueDate).toBe(body.annualDue);
    expect(m.elt.dueDate).toBe(body.eltDue);
    expect(m.transponder.dueDate).toBe(body.transponderDue);
    expect(m.pitotStatic.dueDate).toBe(body.pitotStaticDue);
    expect(m.hundredHour.hoursRemaining).toBeCloseTo(100.0, 1);

    const renter = await loginAs(app, createRenter(db, clock));
    const seen = await renter.get(`/api/aircraft/${plane.id}`);
    expect(seen.body.aircraft.maintenance.annual.dueDate).toBe(body.annualDue);
  });

  it('FR_05: maintenance data rejects invalid dates and a 100-hour Hobbs above the current Hobbs (400)', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { currentHobbs: 1000 });
    const mech = await loginAs(app, createMechanic(db, clock));
    const bad1 = await mech.put(`/api/aircraft/${plane.id}/maintenance`).send({ annualDue: '2027-13-45' });
    expect(bad1.status).toBe(400);
    const bad2 = await mech.put(`/api/aircraft/${plane.id}/maintenance`).send({ last100HourHobbs: 1200 });
    expect(bad2.status).toBe(400);
  });

  it('FR_05: Renters and CFIs cannot change maintenance data (403)', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    for (const u of [createRenter(db, clock), createCfi(db, clock)]) {
      const agent = await loginAs(app, u);
      const res = await agent.put(`/api/aircraft/${plane.id}/maintenance`).send({ annualDue: dateFromNow(clock, 365) });
      expect(res.status, u.role).toBe(403);
    }
  });
});

describe('FR_06 Full logbook scans are staff only', () => {
  it('FR_06: a Mechanic and an Administrator can list and open a full logbook scan', async () => {
    const { app, db, clock, uploadDir } = ctx;
    const plane = createAircraft(db, clock);
    const pageId = insertLogbookPage(db, clock, uploadDir, plane.id);
    for (const u of [createMechanic(db, clock), createAdmin(db, clock)]) {
      const agent = await loginAs(app, u);
      const list = await agent.get(`/api/aircraft/${plane.id}/logbook`);
      expect(list.status, u.role).toBe(200);
      expect(list.body.pages.map((p) => p.id)).toContain(pageId);
      const file = await agent.get(`/api/logbook/${pageId}/file`);
      expect(file.status, u.role).toBe(200);
      expect(file.headers['content-type']).toMatch(/image\/png/);
      expect(Buffer.compare(Buffer.from(file.body), pngBuffer())).toBe(0);
    }
  });

  it('FR_06: a Renter and a CFI get 403 for the logbook list and the scan file', async () => {
    const { app, db, clock, uploadDir } = ctx;
    const plane = createAircraft(db, clock);
    const pageId = insertLogbookPage(db, clock, uploadDir, plane.id);
    for (const u of [createRenter(db, clock), createCfi(db, clock)]) {
      const agent = await loginAs(app, u);
      expect(agent.loginResponse.status).toBe(200);
      const list = await agent.get(`/api/aircraft/${plane.id}/logbook`);
      expect(list.status, u.role).toBe(403);
      const file = await agent.get(`/api/logbook/${pageId}/file`);
      expect(file.status, u.role).toBe(403);
    }
  });

  it('FR_06: aircraft detail for a renter does not expose logbook scan links', async () => {
    const { app, db, clock, uploadDir } = ctx;
    const plane = createAircraft(db, clock);
    insertLogbookPage(db, clock, uploadDir, plane.id);
    const renter = await loginAs(app, createRenter(db, clock));
    const res = await renter.get(`/api/aircraft/${plane.id}`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/\/api\/logbook\//);
  });

  it('FR_06: a Mechanic can upload a logbook scan (PDF/JPG/PNG); a Renter cannot (403)', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    const mech = await loginAs(app, createMechanic(db, clock));
    const ok = await mech
      .post(`/api/aircraft/${plane.id}/logbook`)
      .attach('file', pngBuffer(), { filename: 'airframe-log.png', contentType: 'image/png' });
    expect(ok.status).toBe(201);
    expect(typeof ok.body.page.id).toBe('number');

    const bad = await mech
      .post(`/api/aircraft/${plane.id}/logbook`)
      .attach('file', exeBuffer(), { filename: 'virus.exe', contentType: 'application/octet-stream' });
    expect(bad.status).toBe(400);

    const renter = await loginAs(app, createRenter(db, clock));
    const denied = await renter
      .post(`/api/aircraft/${plane.id}/logbook`)
      .attach('file', pngBuffer(), { filename: 'mine.png', contentType: 'image/png' });
    expect(denied.status).toBe(403);
  });
});
