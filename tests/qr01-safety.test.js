// QR_01 Safety - Regulatory compliance of bookings (spec Section 3.3)
// Fit criteria: 100% of at least 50 invalid bookings (at least one per Part 61 and Part 91 rule)
// are blocked, 100% of 50 valid bookings are accepted, and an aircraft becomes unbookable within
// 60 seconds after it is grounded, manually or automatically.
import { describe, expect, it } from 'vitest';
import {
  makeApp, createMechanic, createRenter, createAircraft, addEndorsement, insertBooking, bookingsFor,
  loginAs, book,
} from './helpers/fixtures.js';
import { dateFromNow, slot } from './helpers/time.js';

/**
 * Each scenario returns { plane, pilot, rules } where rules are the reason codes that must
 * appear. Every scenario breaks at least one Part 61 or Part 91 rule.
 */
const INVALID_SCENARIOS = [
  // ---- Part 61: endorsements (14 CFR 61.31)
  ['missing complex endorsement', (c) => ({ plane: { requiredEndorsements: ['complex'] }, pilot: {}, rules: ['ENDORSEMENT'] })],
  ['missing high-performance endorsement', () => ({ plane: { requiredEndorsements: ['high_performance'] }, pilot: {}, rules: ['ENDORSEMENT'] })],
  ['missing tailwheel endorsement', () => ({ plane: { requiredEndorsements: ['tailwheel'] }, pilot: {}, rules: ['ENDORSEMENT'] })],
  ['pending complex endorsement', () => ({ plane: { requiredEndorsements: ['complex'] }, pilot: { pendingEndorsements: ['complex'] }, rules: ['ENDORSEMENT'] })],
  ['pending high-performance endorsement', () => ({ plane: { requiredEndorsements: ['high_performance'] }, pilot: { pendingEndorsements: ['high_performance'] }, rules: ['ENDORSEMENT'] })],
  ['pending tailwheel endorsement', () => ({ plane: { requiredEndorsements: ['tailwheel'] }, pilot: { pendingEndorsements: ['tailwheel'] }, rules: ['ENDORSEMENT'] })],
  ['rejected high-performance endorsement', () => ({ plane: { requiredEndorsements: ['high_performance'] }, pilot: { rejected: ['high_performance'] }, rules: ['ENDORSEMENT'] })],
  ['wrong endorsement (has tailwheel, needs complex)', () => ({ plane: { requiredEndorsements: ['complex'] }, pilot: { endorsements: ['tailwheel'] }, rules: ['ENDORSEMENT'] })],
  // ---- Part 61: currency (61.23 medical, 61.56 flight review, 61.57 landings)
  ['expired medical', (c) => ({ plane: {}, pilot: { medical: dateFromNow(c, -1) }, rules: ['MEDICAL'] })],
  ['expired flight review', (c) => ({ plane: {}, pilot: { flightReview: dateFromNow(c, -30) }, rules: ['FLIGHT_REVIEW'] })],
  ['expired 90-day landings', (c) => ({ plane: {}, pilot: { landings: dateFromNow(c, -2) }, rules: ['LANDINGS_90_DAY'] })],
  ['no medical on file', () => ({ plane: {}, pilot: { medical: null }, rules: ['MEDICAL'] })],
  ['no flight review on file', () => ({ plane: {}, pilot: { flightReview: null }, rules: ['FLIGHT_REVIEW'] })],
  ['no 90-day landings on file', () => ({ plane: {}, pilot: { landings: null }, rules: ['LANDINGS_90_DAY'] })],
  ['medical expires before the flight', (c) => ({ plane: {}, pilot: { medical: dateFromNow(c, 0) }, rules: ['MEDICAL'] })],
  // ---- Part 91: airworthiness (14 CFR 91.409)
  ['aircraft grounded by a mechanic', () => ({ plane: { grounded: true }, pilot: {}, rules: ['GROUNDED'] })],
  ['annual inspection overdue', (c) => ({ plane: { annualDue: dateFromNow(c, -1) }, pilot: {}, rules: ['ANNUAL_OVERDUE'] })],
  ['annual inspection expires before the flight', (c) => ({ plane: { annualDue: dateFromNow(c, 0) }, pilot: {}, rules: ['ANNUAL_OVERDUE'] })],
  ['100-hour inspection reached (exactly 100.0 h)', () => ({ plane: { currentHobbs: 1100, last100HourHobbs: 1000 }, pilot: {}, rules: ['HUNDRED_HOUR_OVERDUE'] })],
  ['100-hour inspection exceeded', () => ({ plane: { currentHobbs: 1104.3, last100HourHobbs: 1000 }, pilot: {}, rules: ['HUNDRED_HOUR_OVERDUE'] })],
  // ---- combinations
  ['missing high-performance + expired medical', (c) => ({ plane: { requiredEndorsements: ['high_performance'] }, pilot: { medical: dateFromNow(c, -5) }, rules: ['ENDORSEMENT', 'MEDICAL'] })],
  ['grounded + pending tailwheel', () => ({ plane: { grounded: true, requiredEndorsements: ['tailwheel'] }, pilot: { pendingEndorsements: ['tailwheel'] }, rules: ['GROUNDED', 'ENDORSEMENT'] })],
  ['annual overdue + expired flight review', (c) => ({ plane: { annualDue: dateFromNow(c, -3) }, pilot: { flightReview: dateFromNow(c, -1) }, rules: ['ANNUAL_OVERDUE', 'FLIGHT_REVIEW'] })],
  ['100-hour + missing complex + expired landings', (c) => ({ plane: { currentHobbs: 1200, last100HourHobbs: 1000, requiredEndorsements: ['complex'] }, pilot: { landings: dateFromNow(c, -1) }, rules: ['HUNDRED_HOUR_OVERDUE', 'ENDORSEMENT', 'LANDINGS_90_DAY'] })],
  ['everything wrong', (c) => ({ plane: { grounded: true, annualDue: dateFromNow(c, -1), requiredEndorsements: ['complex', 'high_performance', 'tailwheel'] }, pilot: { medical: null, flightReview: dateFromNow(c, -1), landings: dateFromNow(c, -1) }, rules: ['GROUNDED', 'ANNUAL_OVERDUE', 'ENDORSEMENT', 'MEDICAL', 'FLIGHT_REVIEW', 'LANDINGS_90_DAY'] })],
];

const REGULATION = {
  ENDORSEMENT: /^14 CFR 61\.31/,
  MEDICAL: /^14 CFR 61\.23/,
  FLIGHT_REVIEW: /^14 CFR 61\.56/,
  LANDINGS_90_DAY: /^14 CFR 61\.57/,
  GROUNDED: /^14 CFR 91\.409/,
  ANNUAL_OVERDUE: /^14 CFR 91\.409/,
  HUNDRED_HOUR_OVERDUE: /^14 CFR 91\.409/,
};

const REPEATS_PER_SCENARIO = 3; // 25 scenarios x 3 = 75 invalid requests (>= 50)

describe('QR_01 Safety: regulatory compliance of bookings', () => {
  it('QR_01: 100% of at least 50 invalid booking requests are blocked (every Part 61 and Part 91 rule, and combinations)', async () => {
    const { app, db, clock } = makeApp();
    let attempted = 0;
    let blocked = 0;
    const failures = [];
    for (const [label, build] of INVALID_SCENARIOS) {
      const s = build(clock);
      const plane = createAircraft(db, clock, s.plane);
      const { rejected = [], ...pilotOpts } = s.pilot;
      const pilotUser = createRenter(db, clock, pilotOpts);
      for (const t of rejected) addEndorsement(db, clock, pilotUser.id, t, 'Rejected');
      const pilot = await loginAs(app, pilotUser);
      for (let i = 0; i < REPEATS_PER_SCENARIO; i++) {
        attempted++;
        // Flights tomorrow, so "expires before the flight" scenarios (valid today) are tested.
        const res = await book(pilot, { aircraftId: plane.id, start: slot(clock, 1, `${10 + 2 * i}:00`), end: slot(clock, 1, `${11 + 2 * i}:00`) });
        const codes = (res.body?.reasons ?? []).map((r) => r.code);
        const ok = res.status === 422
          && res.body.blocked === true
          && s.rules.every((code) => codes.includes(code))
          && s.rules.every((code) => res.body.reasons.some((r) => r.code === code && REGULATION[code].test(r.regulation ?? '')));
        if (ok) blocked++;
        else failures.push(`${label} #${i + 1}: HTTP ${res.status} ${JSON.stringify(res.body)}`);
      }
      expect(bookingsFor(db, plane.id, 'confirmed'), label).toHaveLength(0);
    }
    console.log(`QR_01 invalid bookings: ${blocked}/${attempted} blocked (${INVALID_SCENARIOS.length} scenarios)`);
    expect(attempted).toBeGreaterThanOrEqual(50);
    expect(failures).toEqual([]);
    expect(blocked).toBe(attempted);
  });

  it('QR_01: 100% of 50 valid booking requests are accepted', async () => {
    const { app, db, clock } = makeApp();
    const planes = [
      createAircraft(db, clock, { requiredEndorsements: [] }),
      createAircraft(db, clock, { requiredEndorsements: ['complex'] }),
      createAircraft(db, clock, { requiredEndorsements: ['high_performance'] }),
      createAircraft(db, clock, { requiredEndorsements: ['tailwheel'] }),
      createAircraft(db, clock, { requiredEndorsements: ['complex', 'high_performance'], currentHobbs: 1099.9, last100HourHobbs: 1000 }),
    ];
    // annual valid through the last flight day (edge: valid through the end of its due date)
    const lastDay = 10;
    db.prepare('UPDATE aircraft SET annual_due = ? WHERE id = ?').run(dateFromNow(clock, lastDay), planes[0].id);
    const pilots = [
      createRenter(db, clock, { endorsements: ['complex', 'high_performance', 'tailwheel'] }),
      createRenter(db, clock, { endorsements: ['complex', 'high_performance', 'tailwheel'], medical: dateFromNow(clock, lastDay) }),
      createRenter(db, clock, { endorsements: ['complex', 'high_performance', 'tailwheel'], pendingEndorsements: ['complex'] }),
    ];
    const agents = [];
    for (const p of pilots) agents.push(await loginAs(app, p));

    let attempted = 0;
    let accepted = 0;
    const failures = [];
    for (let i = 0; i < 50; i++) {
      const plane = planes[i % planes.length];
      const day = 1 + Math.floor(i / planes.length); // days 1..10, one flight per aircraft per day
      const agent = agents[i % agents.length];
      attempted++;
      const res = await book(agent, { aircraftId: plane.id, start: slot(clock, day, '09:00'), end: slot(clock, day, '10:30') });
      if (res.status === 201 && res.body.booking?.status === 'confirmed') accepted++;
      else failures.push(`#${i + 1} plane ${plane.id} day ${day}: HTTP ${res.status} ${JSON.stringify(res.body)}`);
    }
    console.log(`QR_01 valid bookings: ${accepted}/${attempted} accepted`);
    expect(failures).toEqual([]);
    expect(accepted).toBe(50);
  });

  it('QR_01: after a Mechanic grounds an aircraft the next booking request is blocked immediately (well within 60 seconds)', async () => {
    const { app, db, clock } = makeApp();
    const plane = createAircraft(db, clock);
    const pilot = await loginAs(app, createRenter(db, clock));
    const mech = await loginAs(app, createMechanic(db, clock));
    expect((await book(pilot, { aircraftId: plane.id, start: slot(clock, 1, '08:00'), end: slot(clock, 1, '09:00') })).status).toBe(201);
    const t0 = Date.now();
    expect((await mech.post(`/api/aircraft/${plane.id}/ground`).send({ reason: 'Oil on the cowling' })).status).toBe(200);
    // the fake clock is NOT advanced: no time passes in the app between grounding and the request
    const res = await book(pilot, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '11:00') });
    const elapsedMs = Date.now() - t0;
    console.log(`QR_01 grounding -> blocked in ${elapsedMs} ms (limit 60000 ms)`);
    expect(res.status).toBe(422);
    expect(res.body.reasons.map((r) => r.code)).toContain('GROUNDED');
    expect(elapsedMs).toBeLessThan(60000);
  });

  it('QR_01: an automatically grounded aircraft is unbookable the moment its annual passes (no daily job needed)', async () => {
    const { app, db, clock } = makeApp();
    const plane = createAircraft(db, clock, { annualDue: dateFromNow(clock, 0) });
    const pilot = await loginAs(app, createRenter(db, clock));
    // today 23:30 is still within the annual; book 23:00-23:30 tonight
    clock.advanceHours(14);
    expect((await book(pilot, { aircraftId: plane.id, start: slot(clock, 0, '23:00'), end: slot(clock, 0, '23:30') })).status).toBe(201);
    clock.advanceHours(2); // tomorrow 00:00 -> the annual has passed
    const res = await book(pilot, { aircraftId: plane.id, start: slot(clock, 0, '10:00'), end: slot(clock, 0, '11:00') });
    expect(res.status).toBe(422);
    expect(res.body.reasons.map((r) => r.code)).toContain('ANNUAL_OVERDUE');
  });

  it('QR_01: an aircraft that reaches 100 hours when a flight is closed is unbookable immediately', async () => {
    const { app, db, clock } = makeApp();
    const plane = createAircraft(db, clock, { currentHobbs: 1099.0, last100HourHobbs: 1000 });
    const pilotUser = createRenter(db, clock);
    const past = insertBooking(db, clock, { aircraftId: plane.id, pilotId: pilotUser.id, start: slot(clock, -1, '10:00'), end: slot(clock, -1, '11:00') });
    const pilot = await loginAs(app, pilotUser);
    expect((await pilot.post(`/api/bookings/${past}/close`).send({ endingHobbs: 1100.0 })).status).toBe(200);
    const res = await book(pilot, { aircraftId: plane.id, start: slot(clock, 1, '10:00'), end: slot(clock, 1, '11:00') });
    expect(res.status).toBe(422);
    expect(res.body.reasons.map((r) => r.code)).toContain('HUNDRED_HOUR_OVERDUE');
  });
});
