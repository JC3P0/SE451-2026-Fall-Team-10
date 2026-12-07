// Accounts and Roles: FR_01, FR_02 (TEST_PLAN.md "Accounts and Roles")
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  PASSWORD, ROLES, makeApp, createAdmin, createMechanic, createCfi, createRenter,
  createAircraft, loginAs, userCount,
} from './helpers/fixtures.js';

let ctx;
beforeEach(() => {
  ctx = makeApp();
});

describe('FR_01 Login with email and password', () => {
  it('FR_01: login with correct email and password succeeds and returns the user role', async () => {
    const { app, db, clock } = ctx;
    const pilot = createRenter(db, clock, { name: 'Pat Pilot', email: 'pat@aero.test' });
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email: 'pat@aero.test', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: pilot.id, email: 'pat@aero.test', name: 'Pat Pilot', role: ROLES.RENTER });
    expect(res.body.user.password_hash).toBeUndefined();
    expect(res.body.user.passwordHash).toBeUndefined();

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ id: pilot.id, role: ROLES.RENTER });
  });

  it('FR_01: login returns the correct role for each of the four roles', async () => {
    const { app, db, clock } = ctx;
    const users = [
      createRenter(db, clock),
      createCfi(db, clock),
      createMechanic(db, clock),
      createAdmin(db, clock),
    ];
    for (const u of users) {
      const agent = await loginAs(app, u);
      expect(agent.loginResponse.status).toBe(200);
      expect(agent.loginResponse.body.user.role).toBe(u.role);
    }
  });

  it('FR_01: email address is matched case-insensitively', async () => {
    const { app, db, clock } = ctx;
    createRenter(db, clock, { email: 'casey@aero.test' });
    const res = await request(app).post('/api/auth/login').send({ email: 'Casey@Aero.TEST', password: PASSWORD });
    expect(res.status).toBe(200);
  });

  it('FR_01: wrong password returns 401 and creates no session', async () => {
    const { app, db, clock } = ctx;
    createRenter(db, clock, { email: 'pat@aero.test' });
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email: 'pat@aero.test', password: 'wrong-password' });
    expect(res.status).toBe(401);
    expect(typeof res.body.error).toBe('string');
    expect(res.body.user).toBeUndefined();
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(401);
  });

  it('FR_01: unknown email returns 401 and creates no session', async () => {
    const { app } = ctx;
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/login').send({ email: 'nobody@aero.test', password: PASSWORD });
    expect(res.status).toBe(401);
    expect(res.body.user).toBeUndefined();
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(401);
  });

  it('FR_01: missing email or password returns 400 or 401', async () => {
    const { app } = ctx;
    const a = await request(app).post('/api/auth/login').send({ email: 'pat@aero.test' });
    const b = await request(app).post('/api/auth/login').send({ password: PASSWORD });
    expect([400, 401]).toContain(a.status);
    expect([400, 401]).toContain(b.status);
  });

  it('FR_01: API routes other than login return 401 when not logged in', async () => {
    const { app, db, clock } = ctx;
    const plane = createAircraft(db, clock);
    const anon = request(app);
    const calls = [
      anon.get('/api/auth/me'),
      anon.get('/api/aircraft'),
      anon.get(`/api/aircraft/${plane.id}`),
      anon.get(`/api/aircraft/${plane.id}/calendar?view=day&date=2027-02-02`),
      anon.get('/api/bookings/mine'),
      anon.post('/api/bookings').send({ aircraftId: plane.id, start: '2027-02-02T10:00', end: '2027-02-02T12:00' }),
      anon.post('/api/holds').send({ aircraftId: plane.id, start: '2027-02-02T10:00', end: '2027-02-02T12:00' }),
      anon.get('/api/credentials'),
      anon.get('/api/endorsements/pending'),
      anon.get('/api/users'),
      anon.post('/api/users').send({ name: 'X', email: 'x@aero.test', password: PASSWORD, role: ROLES.RENTER }),
      anon.post(`/api/aircraft/${plane.id}/squawks`).send({ description: 'Flat tire' }),
      anon.post(`/api/aircraft/${plane.id}/ground`).send({ reason: 'x' }),
      anon.get('/api/squawks'),
    ];
    const results = await Promise.all(calls);
    for (const res of results) {
      expect(res.status, `${res.req.method} ${res.req.path}`).toBe(401);
    }
  });

  it('FR_01: logout ends the session', async () => {
    const { app, db, clock } = ctx;
    const pilot = createRenter(db, clock);
    const agent = await loginAs(app, pilot);
    expect(agent.loginResponse.status).toBe(200);
    const out = await agent.post('/api/auth/logout');
    expect(out.status).toBe(200);
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(401);
  });
});

describe('FR_02 Only an Administrator creates accounts, one role each', () => {
  const VALID = [ROLES.RENTER, ROLES.CFI, ROLES.MECHANIC, ROLES.ADMIN];

  for (const role of VALID) {
    it(`FR_02: admin can create an account with role "${role}" and the new user can log in`, async () => {
      const { app, db, clock } = ctx;
      const admin = await loginAs(app, createAdmin(db, clock));
      const email = `new-${role.replace(/\s/g, '').toLowerCase()}@aero.test`;
      const res = await admin.post('/api/users').send({ name: `New ${role}`, email, password: 'S3cure-pass', role });
      expect(res.status).toBe(201);
      expect(res.body.user).toMatchObject({ name: `New ${role}`, email, role });
      expect(typeof res.body.user.id).toBe('number');
      expect(res.body.user.password).toBeUndefined();

      const login = await request(app).post('/api/auth/login').send({ email, password: 'S3cure-pass' });
      expect(login.status).toBe(200);
      expect(login.body.user.role).toBe(role);
    });
  }

  it('FR_02: passwords are stored as bcrypt hashes, never in plain text', async () => {
    const { app, db, clock } = ctx;
    const admin = await loginAs(app, createAdmin(db, clock));
    const res = await admin.post('/api/users').send({ name: 'Hash Me', email: 'hash@aero.test', password: 'S3cure-pass', role: ROLES.RENTER });
    expect(res.status).toBe(201);
    const row = db.prepare('SELECT password_hash FROM users WHERE email = ?').get('hash@aero.test');
    expect(row.password_hash).not.toBe('S3cure-pass');
    expect(row.password_hash).toMatch(/^\$2[aby]\$/);
  });

  it('FR_02: admin can list all accounts with their roles', async () => {
    const { app, db, clock } = ctx;
    const adminUser = createAdmin(db, clock);
    const pilot = createRenter(db, clock);
    const admin = await loginAs(app, adminUser);
    const res = await admin.get('/api/users');
    expect(res.status).toBe(200);
    const byId = Object.fromEntries(res.body.users.map((u) => [u.id, u]));
    expect(byId[pilot.id]).toMatchObject({ email: pilot.email, role: ROLES.RENTER });
    expect(byId[adminUser.id]).toMatchObject({ role: ROLES.ADMIN });
    for (const u of res.body.users) expect(u.password_hash).toBeUndefined();
  });

  const INVALID_ROLES = [
    ['"Plane Owner"', 'Plane Owner'],
    ['an empty string', ''],
    ['a lower-case alias "admin"', 'admin'],
    ['two roles in an array', [ROLES.RENTER, ROLES.CFI]],
    ['null', null],
  ];
  for (const [label, role] of INVALID_ROLES) {
    it(`FR_02: creating an account with role ${label} returns 400`, async () => {
      const { app, db, clock } = ctx;
      const admin = await loginAs(app, createAdmin(db, clock));
      const before = userCount(db);
      const res = await admin.post('/api/users').send({ name: 'Bad Role', email: 'badrole@aero.test', password: 'S3cure-pass', role });
      expect(res.status).toBe(400);
      expect(typeof res.body.error).toBe('string');
      expect(userCount(db)).toBe(before);
    });
  }

  it('FR_02: creating an account with no role returns 400', async () => {
    const { app, db, clock } = ctx;
    const admin = await loginAs(app, createAdmin(db, clock));
    const before = userCount(db);
    const res = await admin.post('/api/users').send({ name: 'No Role', email: 'norole@aero.test', password: 'S3cure-pass' });
    expect(res.status).toBe(400);
    expect(userCount(db)).toBe(before);
  });

  it('FR_02: missing name, email or password returns 400', async () => {
    const { app, db, clock } = ctx;
    const admin = await loginAs(app, createAdmin(db, clock));
    const before = userCount(db);
    const base = { name: 'Some One', email: 'someone@aero.test', password: 'S3cure-pass', role: ROLES.RENTER };
    for (const field of ['name', 'email', 'password']) {
      const body = { ...base };
      delete body[field];
      const res = await admin.post('/api/users').send(body);
      expect(res.status, `missing ${field}`).toBe(400);
    }
    expect(userCount(db)).toBe(before);
  });

  it('FR_02: creating an account with an email that already exists returns 409', async () => {
    const { app, db, clock } = ctx;
    createRenter(db, clock, { email: 'taken@aero.test' });
    const admin = await loginAs(app, createAdmin(db, clock));
    const res = await admin.post('/api/users').send({ name: 'Dup', email: 'TAKEN@aero.test', password: 'S3cure-pass', role: ROLES.RENTER });
    expect(res.status).toBe(409);
  });

  const NON_ADMINS = [
    ['Renter Pilot', (db, clock) => createRenter(db, clock)],
    ['CFI', (db, clock) => createCfi(db, clock)],
    ['Mechanic', (db, clock) => createMechanic(db, clock)],
  ];
  for (const [label, make] of NON_ADMINS) {
    it(`FR_02: a ${label} cannot create accounts (403) or list accounts (403)`, async () => {
      const { app, db, clock } = ctx;
      const agent = await loginAs(app, make(db, clock));
      const before = userCount(db);
      const res = await agent.post('/api/users').send({ name: 'Sneaky', email: 'sneaky@aero.test', password: 'S3cure-pass', role: ROLES.ADMIN });
      expect(res.status).toBe(403);
      expect(userCount(db)).toBe(before);
      const list = await agent.get('/api/users');
      expect(list.status).toBe(403);
    });
  }

  it('FR_02: there is no self-sign-up route', async () => {
    const { app, db } = ctx;
    const before = userCount(db);
    const body = { name: 'Self Signup', email: 'self@aero.test', password: 'S3cure-pass', role: ROLES.RENTER };
    for (const path of ['/api/auth/register', '/api/auth/signup', '/api/signup', '/api/register', '/api/users']) {
      const res = await request(app).post(path).send(body);
      expect([401, 404], `${path} -> ${res.status}`).toContain(res.status);
    }
    expect(userCount(db)).toBe(before);
    const login = await request(app).post('/api/auth/login').send({ email: 'self@aero.test', password: 'S3cure-pass' });
    expect(login.status).toBe(401);
  });
});
