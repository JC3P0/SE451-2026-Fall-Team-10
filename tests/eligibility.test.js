// Pilot Eligibility (14 CFR Part 61): FR_13, FR_14, FR_15, FR_16, FR_17, FR_18
import { beforeEach, describe, expect, it } from 'vitest';
import {
  makeApp, createAdmin, createMechanic, createCfi, createRenter, createAircraft, addEndorsement,
  setCurrency, insertBooking, insertMaintenanceBlock, bookingsFor, outbox, loginAs, book,
  expectBlocked, pdfBuffer, pngBuffer, jpgBuffer, exeBuffer, docxBuffer, pdfOfSize, TEN_MB,
} from './helpers/fixtures.js';
import { dateFromNow, slot } from './helpers/time.js';

let ctx;
beforeEach(() => {
  ctx = makeApp(); // now = Monday 2027-02-01 08:00 local
});

/** POST /api/credentials/uploads as multipart/form-data. */
function upload(agent, { type, endorsementType, expiresOn, dateSigned, buffer = pdfBuffer(), filename = 'document.pdf', contentType = 'application/pdf' }) {
  let r = agent.post('/api/credentials/uploads');
  if (type !== undefined) r = r.field('type', type);
  if (endorsementType) r = r.field('endorsementType', endorsementType);
  if (expiresOn) r = r.field('expiresOn', expiresOn);
  if (dateSigned) r = r.field('dateSigned', dateSigned);
  if (buffer) r = r.attach('file', buffer, { filename, contentType });
  return r;
}

const tomorrow = (clock) => ({ start: slot(clock, 1, '10:00'), end: slot(clock, 1, '12:00') });

describe('FR_13 Upload certificates, medicals and endorsements', () => {
  const OK_FILES = [
    ['PDF', pdfBuffer, 'medical.pdf', 'application/pdf'],
    ['JPG', jpgBuffer, 'medical.jpg', 'image/jpeg'],
    ['PNG', pngBuffer, 'medical.png', 'image/png'],
  ];
  for (const [label, make, filename, contentType] of OK_FILES) {
    it(`FR_13: a pilot can upload a ${label} file`, async () => {
      const { app, db, clock } = ctx;
      const pilot = await loginAs(app, createRenter(db, clock));
      const res = await upload(pilot, { type: 'medical', expiresOn: dateFromNow(clock, 400), buffer: make(), filename, contentType });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      expect(res.body.document).toMatchObject({ type: 'medical', originalName: filename, sizeBytes: make().length });
      expect(typeof res.body.document.id).toBe('number');
      expect(typeof res.body.message).toBe('string');
    });
  }

  it('FR_13: a pilot can upload a certificate, a medical and an endorsement', async () => {
    const { app, db, clock } = ctx;
    const pilot = await loginAs(app, createRenter(db, clock));
    const cert = await upload(pilot, { type: 'certificate', filename: 'private-pilot.pdf' });
    const med = await upload(pilot, { type: 'medical', expiresOn: dateFromNow(clock, 400) });
    const end = await upload(pilot, { type: 'endorsement', endorsementType: 'tailwheel', dateSigned: dateFromNow(clock, -2) });
    expect(cert.status).toBe(201);
    expect(med.status).toBe(201);
    expect(end.status).toBe(201);
    const creds = await pilot.get('/api/credentials');
    expect(creds.status).toBe(200);
    expect(creds.body.documents.map((d) => d.type).sort()).toEqual(['certificate', 'endorsement', 'medical']);
  });

  it('FR_13: a file of exactly 10 MB is accepted', async () => {
    const { app, db, clock } = ctx;
    const pilot = await loginAs(app, createRenter(db, clock));
    const res = await upload(pilot, { type: 'certificate', buffer: pdfOfSize(TEN_MB), filename: 'big.pdf' });
    expect(res.status).toBe(201);
    expect(res.body.document.sizeBytes).toBe(TEN_MB);
  });

  it('FR_13: a file over 10 MB is rejected (400 or 413) and nothing is stored', async () => {
    const { app, db, clock } = ctx;
    const pilot = await loginAs(app, createRenter(db, clock));
    expect(pilot.loginResponse.status).toBe(200);
    const res = await upload(pilot, { type: 'certificate', buffer: pdfOfSize(TEN_MB + 1), filename: 'too-big.pdf' });
    expect([400, 413]).toContain(res.status);
    expect(res.body.error).toMatch(/10 ?MB/i);
    expect(db.prepare('SELECT COUNT(*) AS n FROM documents').get().n).toBe(0);
  });

  const BAD_FILES = [
    ['.exe', exeBuffer, 'setup.exe', 'application/octet-stream'],
    ['.docx', docxBuffer, 'medical.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['.gif', () => Buffer.from('GIF89a........'), 'medical.gif', 'image/gif'],
    ['.exe renamed to .pdf with a wrong MIME type', exeBuffer, 'medical.pdf', 'application/x-msdownload'],
  ];
  for (const [label, make, filename, contentType] of BAD_FILES) {
    it(`FR_13: a ${label} file is rejected with 400`, async () => {
      const { app, db, clock } = ctx;
      const pilot = await loginAs(app, createRenter(db, clock));
      expect(pilot.loginResponse.status).toBe(200);
      const res = await upload(pilot, { type: 'medical', expiresOn: dateFromNow(clock, 400), buffer: make(), filename, contentType });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/PDF|JPG|PNG/i);
      expect(db.prepare('SELECT COUNT(*) AS n FROM documents').get().n).toBe(0);
    });
  }

  it('FR_13: a missing file, an unknown document type, or an endorsement without its type returns 400', async () => {
    const { app, db, clock } = ctx;
    const pilot = await loginAs(app, createRenter(db, clock));
    expect((await upload(pilot, { type: 'medical', expiresOn: dateFromNow(clock, 400), buffer: null })).status).toBe(400);
    expect((await upload(pilot, { type: 'bill_of_sale' })).status).toBe(400);
    expect((await upload(pilot, { type: 'endorsement' })).status).toBe(400);
    expect((await upload(pilot, { type: 'endorsement', endorsementType: 'seaplane' })).status).toBe(400);
  });
});

describe('FR_14 Endorsements count only after CFI approval with a certificate number', () => {
  async function pilotWithPendingTailwheel() {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { tailNumber: 'N13579', makeModel: 'Citabria 7ECA', requiredEndorsements: ['tailwheel'] });
    const riley = createRenter(db, clock, { name: 'Riley Student' });
    const rileyAgent = await loginAs(app, riley);
    const up = await upload(rileyAgent, { type: 'endorsement', endorsementType: 'tailwheel', dateSigned: dateFromNow(clock, -1) });
    return { plane, riley, rileyAgent, up };
  }

  it('FR_14: a newly uploaded endorsement has status Pending and does not count toward eligibility', async () => {
    const { db, clock } = ctx;
    const { plane, rileyAgent, up } = await pilotWithPendingTailwheel();
    expect(up.status).toBe(201);
    expect(up.body.endorsement).toMatchObject({ type: 'tailwheel', status: 'Pending' });
    const creds = await rileyAgent.get('/api/credentials');
    expect(creds.body.endorsements.find((e) => e.id === up.body.endorsement.id).status).toBe('Pending');
    const res = await book(rileyAgent, { aircraftId: plane.id, ...tomorrow(clock) });
    expectBlocked(res, { regulation: /^14 CFR 61\.31/, code: 'ENDORSEMENT' });
    expect(bookingsFor(db, plane.id)).toHaveLength(0);
  });

  it('FR_14: a CFI sees pending endorsements and can open the uploaded file', async () => {
    const { app, db, clock } = ctx;
    const { riley, up } = await pilotWithPendingTailwheel();
    const cfi = await loginAs(app, createCfi(db, clock));
    const pending = await cfi.get('/api/endorsements/pending');
    expect(pending.status).toBe(200);
    const item = pending.body.endorsements.find((e) => e.id === up.body.endorsement.id);
    expect(item).toMatchObject({ pilotId: riley.id, pilotName: 'Riley Student', type: 'tailwheel', status: 'Pending', documentId: up.body.document.id });
    const file = await cfi.get(`/api/documents/${up.body.document.id}/file`);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toMatch(/application\/pdf/);
    // another renter cannot open Riley's document
    const other = await loginAs(app, createRenter(db, clock));
    expect((await other.get(`/api/documents/${up.body.document.id}/file`)).status).toBe(403);
  });

  it('FR_14: CFI approval with a CFI certificate number sets Approved and the endorsement then counts', async () => {
    const { app, db, clock } = ctx;
    const { plane, rileyAgent, up } = await pilotWithPendingTailwheel();
    const cfiUser = createCfi(db, clock, { name: 'Casey Instructor' });
    const cfi = await loginAs(app, cfiUser);
    const ok = await cfi.post(`/api/endorsements/${up.body.endorsement.id}/approve`).send({ cfiCertificateNumber: '3456789CFI' });
    expect(ok.status).toBe(200);
    expect(ok.body.endorsement).toMatchObject({ status: 'Approved', cfiCertificateNumber: '3456789CFI', reviewedBy: cfiUser.id });
    const creds = await rileyAgent.get('/api/credentials');
    expect(creds.body.endorsements.find((e) => e.id === up.body.endorsement.id).status).toBe('Approved');
    const res = await book(rileyAgent, { aircraftId: plane.id, ...tomorrow(clock) });
    expect(res.status).toBe(201);
    expect(res.body.booking.status).toBe('confirmed');
  });

  it('FR_14: approval without a CFI certificate number returns 400 and the endorsement stays Pending', async () => {
    const { app, db, clock } = ctx;
    const { up } = await pilotWithPendingTailwheel();
    const cfi = await loginAs(app, createCfi(db, clock));
    expect((await cfi.post(`/api/endorsements/${up.body.endorsement.id}/approve`).send({})).status).toBe(400);
    expect((await cfi.post(`/api/endorsements/${up.body.endorsement.id}/approve`).send({ cfiCertificateNumber: '   ' })).status).toBe(400);
    const row = db.prepare('SELECT status FROM endorsements WHERE id = ?').get(up.body.endorsement.id);
    expect(row.status).toBe('Pending');
  });

  it('FR_14: a Renter, a Mechanic or an Administrator cannot approve an endorsement (403)', async () => {
    const { app, db, clock } = ctx;
    const { rileyAgent, up } = await pilotWithPendingTailwheel();
    const others = [rileyAgent, await loginAs(app, createMechanic(db, clock)), await loginAs(app, createAdmin(db, clock))];
    for (const agent of others) {
      const res = await agent.post(`/api/endorsements/${up.body.endorsement.id}/approve`).send({ cfiCertificateNumber: '3456789CFI' });
      expect(res.status).toBe(403);
    }
    const row = db.prepare('SELECT status FROM endorsements WHERE id = ?').get(up.body.endorsement.id);
    expect(row.status).toBe('Pending');
  });

  it('FR_14: a CFI can reject an upload; a rejected endorsement does not count', async () => {
    const { app, db, clock } = ctx;
    const { plane, rileyAgent, up } = await pilotWithPendingTailwheel();
    const cfi = await loginAs(app, createCfi(db, clock));
    const res = await cfi.post(`/api/endorsements/${up.body.endorsement.id}/reject`).send({ note: 'Signature missing' });
    expect(res.status).toBe(200);
    expect(res.body.endorsement.status).toBe('Rejected');
    expectBlocked(await book(rileyAgent, { aircraftId: plane.id, ...tomorrow(clock) }), { regulation: /^14 CFR 61\.31/ });
  });
});

describe('FR_15 Expiration date for each currency item', () => {
  const ITEMS = [
    ['medical', 'medical', 'medical'],
    ['flight review', 'flight_review', 'flightReview'],
    ['90-day takeoffs and landings', 'landings_90_day', 'landings90Day'],
  ];
  for (const [label, type, key] of ITEMS) {
    it(`FR_15: ${label} stores an expiration date that is returned on the credentials page`, async () => {
      const { app, db, clock } = ctx;
      const pilot = await loginAs(app, createRenter(db, clock, { medical: null, flightReview: null, landings: null }));
      const expiresOn = dateFromNow(clock, 120);
      const res = await upload(pilot, { type, expiresOn });
      expect(res.status).toBe(201);
      const creds = await pilot.get('/api/credentials');
      expect(creds.status).toBe(200);
      expect(creds.body.currency[key]).toMatchObject({ expiresOn, status: 'Current' });
      expect(creds.body.currency[key].regulation).toMatch(/^14 CFR 61\./);
    });
  }

  it('FR_15: a medical, flight review or 90-day landings upload without an expiration date returns 400', async () => {
    const { app, db, clock } = ctx;
    const pilot = await loginAs(app, createRenter(db, clock));
    expect(pilot.loginResponse.status).toBe(200);
    for (const type of ['medical', 'flight_review', 'landings_90_day']) {
      const res = await upload(pilot, { type });
      expect(res.status, type).toBe(400);
    }
  });

  it('FR_15: the credentials page labels items Current, Due soon, Expired and Not on file', async () => {
    const { app, db, clock } = ctx;
    const user = createRenter(db, clock, {
      medical: dateFromNow(clock, -1),
      flightReview: dateFromNow(clock, 20),
      landings: null,
    });
    const pilot = await loginAs(app, user);
    const creds = await pilot.get('/api/credentials');
    expect(creds.status).toBe(200);
    expect(creds.body.currency.medical).toMatchObject({ expiresOn: dateFromNow(clock, -1), status: 'Expired' });
    expect(creds.body.currency.flightReview).toMatchObject({ expiresOn: dateFromNow(clock, 20), status: 'Due soon' });
    expect(creds.body.currency.landings90Day).toMatchObject({ expiresOn: null, status: 'Not on file' });
  });

  it('FR_15: a newer upload replaces the stored expiration date', async () => {
    const { app, db, clock } = ctx;
    const pilot = await loginAs(app, createRenter(db, clock, { medical: dateFromNow(clock, 5) }));
    expect((await upload(pilot, { type: 'medical', expiresOn: dateFromNow(clock, 700) })).status).toBe(201);
    const creds = await pilot.get('/api/credentials');
    expect(creds.body.currency.medical.expiresOn).toBe(dateFromNow(clock, 700));
  });
});

describe('FR_16 Block bookings for missing endorsements or expired currency', () => {
  const ENDORSEMENTS = [
    ['complex', 'complex'],
    ['high-performance', 'high_performance'],
    ['tailwheel', 'tailwheel'],
  ];
  for (const [label, type] of ENDORSEMENTS) {
    it(`FR_16: booking an aircraft that requires a ${label} endorsement without an approved one is blocked`, async () => {
      const { app, db, clock } = ctx;
      const plane = createAircraft(db, clock, { requiredEndorsements: [type] });
      const pilot = await loginAs(app, createRenter(db, clock));
      const res = await book(pilot, { aircraftId: plane.id, ...tomorrow(clock) });
      expectBlocked(res, { regulation: /^14 CFR 61\.31/, code: 'ENDORSEMENT' });
      expect(res.body.reasons.find((r) => r.code === 'ENDORSEMENT').item).toBe(type);
      expect(bookingsFor(db, plane.id)).toHaveLength(0);
    });

    it(`FR_16: a PENDING ${label} endorsement still blocks`, async () => {
      const { app, db, clock } = ctx;
      const plane = createAircraft(db, clock, { requiredEndorsements: [type] });
      const pilot = await loginAs(app, createRenter(db, clock, { pendingEndorsements: [type] }));
      const res = await book(pilot, { aircraftId: plane.id, ...tomorrow(clock) });
      expectBlocked(res, { regulation: /^14 CFR 61\.31/, code: 'ENDORSEMENT' });
      expect(bookingsFor(db, plane.id)).toHaveLength(0);
    });
  }

  const CURRENCY = [
    ['medical', { medical: 'EXPIRED' }, 'MEDICAL', /^14 CFR 61\.23/],
    ['flight review', { flightReview: 'EXPIRED' }, 'FLIGHT_REVIEW', /^14 CFR 61\.56/],
    ['90-day landings', { landings: 'EXPIRED' }, 'LANDINGS_90_DAY', /^14 CFR 61\.57/],
  ];
  for (const [label, override, code, regulation] of CURRENCY) {
    it(`FR_16: booking with an expired ${label} is blocked`, async () => {
      const { app, db, clock } = ctx;
      const plane = createAircraft(db, clock);
      const opts = Object.fromEntries(Object.keys(override).map((k) => [k, dateFromNow(clock, -1)]));
      const pilot = await loginAs(app, createRenter(db, clock, opts));
      const res = await book(pilot, { aircraftId: plane.id, ...tomorrow(clock) });
      expectBlocked(res, { regulation, code });
      expect(bookingsFor(db, plane.id)).toHaveLength(0);
    });

    it(`FR_16: booking with no ${label} on file is blocked`, async () => {
      const { app, db, clock } = ctx;
      const plane = createAircraft(db, clock);
      const opts = Object.fromEntries(Object.keys(override).map((k) => [k, null]));
      const pilot = await loginAs(app, createRenter(db, clock, opts));
      const res = await book(pilot, { aircraftId: plane.id, ...tomorrow(clock) });
      expectBlocked(res, { regulation, code });
    });
  }

  it('FR_16: a currency item that expires before the booked flight blocks that booking', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    const pilot = await loginAs(app, createRenter(db, clock, { medical: dateFromNow(clock, 3) }));
    const ok = await book(pilot, { aircraftId: plane.id, start: slot(clock, 3, '10:00'), end: slot(clock, 3, '12:00') });
    expect(ok.status).toBe(201); // valid through the end of its expiration day
    const res = await book(pilot, { aircraftId: plane.id, start: slot(clock, 4, '10:00'), end: slot(clock, 4, '12:00') });
    expectBlocked(res, { regulation: /^14 CFR 61\.23/, code: 'MEDICAL' });
  });

  it('FR_16: a pilot with all approved endorsements and current items can book (allowed)', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { requiredEndorsements: ['complex', 'high_performance', 'tailwheel'] });
    const pilot = await loginAs(app, createRenter(db, clock, { endorsements: ['complex', 'high_performance', 'tailwheel'] }));
    const res = await book(pilot, { aircraftId: plane.id, ...tomorrow(clock) });
    expect(res.status).toBe(201);
    expect(res.body.booking.status).toBe('confirmed');
  });

  it('FR_16: having one endorsement does not satisfy a different required endorsement', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { requiredEndorsements: ['complex', 'high_performance'] });
    const pilot = await loginAs(app, createRenter(db, clock, { endorsements: ['complex', 'tailwheel'] }));
    const res = await book(pilot, { aircraftId: plane.id, ...tomorrow(clock) });
    expectBlocked(res, { regulation: /^14 CFR 61\.31/, code: 'ENDORSEMENT' });
    const items = res.body.reasons.filter((r) => r.code === 'ENDORSEMENT').map((r) => r.item);
    expect(items).toEqual(['high_performance']);
  });

  it('FR_16: every failed rule is listed when several apply', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { requiredEndorsements: ['high_performance'] });
    const pilot = await loginAs(app, createRenter(db, clock, { medical: dateFromNow(clock, -10), flightReview: dateFromNow(clock, -1) }));
    const res = await book(pilot, { aircraftId: plane.id, ...tomorrow(clock) });
    expectBlocked(res);
    expect(res.body.reasons.map((r) => r.code).sort()).toEqual(['ENDORSEMENT', 'FLIGHT_REVIEW', 'MEDICAL']);
  });

  it('FR_16: an ineligible pilot cannot be placed on standby either', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    const good = createRenter(db, clock);
    insertBooking(db, clock, { aircraftId: plane.id, pilotId: good.id, ...tomorrow(clock) });
    const pilot = await loginAs(app, createRenter(db, clock, { medical: dateFromNow(clock, -1) }));
    const res = await book(pilot, { aircraftId: plane.id, ...tomorrow(clock), standby: true });
    expectBlocked(res, { regulation: /^14 CFR 61\.23/ });
    expect(bookingsFor(db, plane.id, 'standby')).toHaveLength(0);
  });

  it('FR_16: the eligibility check for the booking panel lists each check and the overall result', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock, { requiredEndorsements: ['high_performance'] });
    const okPilot = await loginAs(app, createRenter(db, clock, { endorsements: ['high_performance'] }));
    const badPilot = await loginAs(app, createRenter(db, clock));
    const q = `/api/eligibility?aircraftId=${plane.id}&start=${slot(clock, 1, '10:00')}&end=${slot(clock, 1, '12:00')}`;
    const ok = await okPilot.get(q);
    expect(ok.status).toBe(200);
    expect(ok.body.eligible).toBe(true);
    expect(ok.body.checks.map((c) => c.item)).toEqual(expect.arrayContaining(['medical', 'flight_review', 'landings_90_day', 'high_performance', 'airworthiness']));
    expect(ok.body.checks.every((c) => c.ok === true)).toBe(true);
    const bad = await badPilot.get(q);
    expect(bad.status).toBe(200);
    expect(bad.body.eligible).toBe(false);
    const hp = bad.body.checks.find((c) => c.item === 'high_performance');
    expect(hp).toMatchObject({ ok: false });
    expect(hp.regulation).toMatch(/^14 CFR 61\.31/);
  });
});

describe('FR_17 Blocked bookings show the reason and the regulation', () => {
  const CASES = [
    ['missing endorsement', { requiredEndorsements: ['tailwheel'] }, {}, /^14 CFR 61\.31/],
    ['expired medical', {}, { medical: 'past' }, /^14 CFR 61\.23/],
    ['expired flight review', {}, { flightReview: 'past' }, /^14 CFR 61\.56/],
    ['expired 90-day landings', {}, { landings: 'past' }, /^14 CFR 61\.57/],
    ['grounded aircraft', { grounded: true }, {}, /^14 CFR 91\.409/],
    ['overdue annual inspection', { annualDue: 'past' }, {}, /^14 CFR 91\.409/],
    ['100-hour inspection reached', { currentHobbs: 1050, last100HourHobbs: 950 }, {}, /^14 CFR 91\.409/],
  ];
  for (const [label, planeOpts, pilotOpts, regulation] of CASES) {
    it(`FR_17: a booking blocked for ${label} states what, why, the regulation and the next step`, async () => {
      const { app, db, clock } = ctx;
      const fix = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === 'past' ? dateFromNow(clock, -1) : v]));
      const plane = createAircraft(db, clock, { tailNumber: 'N24680', ...fix(planeOpts) });
      const pilot = await loginAs(app, createRenter(db, clock, fix(pilotOpts)));
      const res = await book(pilot, { aircraftId: plane.id, ...tomorrow(clock) });
      expectBlocked(res, { regulation });
      expect(res.body.error).toMatch(/N24680/); // what was blocked
      expect(res.body.error).toMatch(/14 CFR/); // the human-readable message cites the rule
    });
  }

  it('FR_17: a slot conflict explains what was blocked and what the user can do next (no regulation)', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    insertMaintenanceBlock(db, clock, { aircraftId: plane.id, ...tomorrow(clock) });
    const pilot = await loginAs(app, createRenter(db, clock));
    const res = await book(pilot, { aircraftId: plane.id, ...tomorrow(clock) });
    expect(res.status).toBe(409);
    expect(res.body.error.length).toBeGreaterThan(0);
    expect(res.body.nextStep.length).toBeGreaterThan(0);
    expect(res.body.reasons[0]).toMatchObject({ code: 'MAINTENANCE_BLOCK', regulation: null });
  });
});

describe('FR_18 Email a pilot 30 days before a currency item expires', () => {
  it('FR_18: runDailyJobs emails the pilot exactly 30 days before expiry (not at 31, and not twice)', async () => {
    const { app, db, clock } = ctx;
    const pilot = createRenter(db, clock, { email: 'taylor@aero.test', flightReview: dateFromNow(clock, 31) });
    const mine = () => outbox(db, 'FR_18').filter((m) => m.to_email === 'taylor@aero.test');

    app.locals.runDailyJobs(); // 31 days before
    expect(mine()).toHaveLength(0);

    clock.advanceDays(1); // 30 days before
    app.locals.runDailyJobs();
    expect(mine()).toHaveLength(1);
    expect(mine()[0].subject).toMatch(/flight review/i);
    expect(mine()[0].body).toContain(dateFromNow(clock, 30));
    expect(mine()[0].to_user_id).toBe(pilot.id);

    app.locals.runDailyJobs(); // same day again
    clock.advanceDays(1); // 29 days before
    app.locals.runDailyJobs();
    expect(mine()).toHaveLength(1);
  });

  it('FR_18: each currency item (medical, flight review, 90-day landings) gets its own reminder', () => {
    const { app, db, clock } = ctx;
    const d30 = dateFromNow(clock, 30);
    createRenter(db, clock, { email: 'all@aero.test', medical: d30, flightReview: d30, landings: d30 });
    createRenter(db, clock, { email: 'later@aero.test', medical: dateFromNow(clock, 45) });
    app.locals.runDailyJobs();
    const mails = outbox(db, 'FR_18');
    expect(mails.filter((m) => m.to_email === 'all@aero.test')).toHaveLength(3);
    expect(mails.filter((m) => m.to_email === 'later@aero.test')).toHaveLength(0);
    const subjects = mails.map((m) => m.subject).join(' | ');
    expect(subjects).toMatch(/medical/i);
    expect(subjects).toMatch(/flight review/i);
    expect(subjects).toMatch(/90-day/i);
  });

  it('FR_18: a reminder that was missed (e.g. server down) is still sent once while under 30 days', () => {
    const { app, db, clock } = ctx;
    createRenter(db, clock, { email: 'late@aero.test', medical: dateFromNow(clock, 25) });
    app.locals.runDailyJobs();
    app.locals.runDailyJobs();
    expect(outbox(db, 'FR_18').filter((m) => m.to_email === 'late@aero.test')).toHaveLength(1);
  });

  it('FR_18: daily jobs also run when a user logs in', async () => {
    const { app, db, clock } = ctx;
    createRenter(db, clock, { email: 'soon@aero.test', medical: dateFromNow(clock, 30) });
    const someone = await loginAs(app, createRenter(db, clock));
    expect(someone.loginResponse.status).toBe(200);
    expect(outbox(db, 'FR_18').filter((m) => m.to_email === 'soon@aero.test')).toHaveLength(1);
  });

  it('FR_18: no reminder is sent for items expiring later than 30 days or for endorsements (they do not expire)', () => {
    const { app, db, clock } = ctx;
    const u = createRenter(db, clock, { email: 'endorsed@aero.test' });
    addEndorsement(db, clock, u.id, 'complex', 'Approved');
    setCurrency(db, clock, u.id, 'medical', dateFromNow(clock, 300));
    app.locals.runDailyJobs();
    expect(outbox(db, 'FR_18').filter((m) => m.to_email === 'endorsed@aero.test')).toHaveLength(0);
  });
});
