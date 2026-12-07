// Shared helpers for the Playwright browser tests (Phase 3).
import { expect, request as pwRequest } from '@playwright/test';

export const PASSWORD = 'password123'; // KIT DEMO_PLAN.md §2 (local demo only)

export const ACCOUNTS = {
  admin: { email: 'admin@aero.test', name: 'Alex Admin', role: 'Administrator' },
  mechanic: { email: 'mechanic@aero.test', name: 'Max Mechanic', role: 'Mechanic' },
  cfi: { email: 'cfi@aero.test', name: 'Casey Instructor', role: 'CFI' },
  pat: { email: 'pat@aero.test', name: 'Pat Pilot', role: 'Renter Pilot' },
  jordan: { email: 'jordan@aero.test', name: 'Jordan Pilot', role: 'Renter Pilot' },
  sam: { email: 'sam@aero.test', name: 'Sam Expired', role: 'Renter Pilot' },
  riley: { email: 'riley@aero.test', name: 'Riley Student', role: 'Renter Pilot' },
  taylor: { email: 'taylor@aero.test', name: 'Taylor Soon', role: 'Renter Pilot' },
};

// Spec Table 1: menu items by role, in order.
export const MENUS = {
  'Renter Pilot': ['Fleet', 'Schedule', 'My Bookings', 'My Credentials'],
  CFI: ['Fleet', 'Schedule', 'My Bookings', 'Endorsement Reviews'],
  Mechanic: ['Fleet', 'Maintenance', 'Squawks'],
  Administrator: ['Fleet', 'Schedule', 'Users', 'Aircraft & Rates'],
};

/** Reload the demo seed data (same as `npm run seed`) so every test starts from the same state. */
export async function resetDemo(baseURL) {
  const api = await pwRequest.newContext({ baseURL });
  try {
    const login = await api.post('/api/auth/login', { data: { email: ACCOUNTS.admin.email, password: PASSWORD } });
    expect(login.ok(), 'admin can log in to reset the demo data').toBeTruthy();
    const reset = await api.post('/api/demo/reset');
    expect(reset.ok(), 'POST /api/demo/reset succeeds').toBeTruthy();
  } finally {
    await api.dispose();
  }
}

/** Log in through the login page (FR_01) and wait for the first page after login. */
export async function login(page, who) {
  const acct = typeof who === 'string' ? ACCOUNTS[who] : who;
  await page.goto('/');
  await page.getByLabel('Email').fill(acct.email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.locator('#whoami')).toContainText(acct.name);
}

/** Local date n days from today as YYYY-MM-DD (the server runs on the same machine). */
export function dayFromToday(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The schedule grid cell for an aircraft and a half-hour start time on a date. */
export function slot(page, tail, date, hhmm) {
  return page.locator(`#schedule-grid td.slot[data-tail="${tail}"][data-start="${date}T${hhmm}"]`);
}

/** Open the Schedule page from the top menu and move to tomorrow. */
export async function openScheduleTomorrow(page) {
  await page.locator('#menu').getByRole('link', { name: 'Schedule' }).click();
  await page.getByRole('button', { name: /Next day/ }).click();
  await expect(page.locator('#schedule-date')).toHaveAttribute('data-date', dayFromToday(1));
}

/**
 * Counts every click or tap the user makes (QR_03). A native drop-down choice counts as 2
 * (open the list + choose an option). See DECISIONS.md D-91.
 */
export function clickCounter(page, { touch = false } = {}) {
  let count = 0;
  return {
    get count() {
      return count;
    },
    async click(locator) {
      if (touch) await locator.tap();
      else await locator.click();
      count += 1;
    },
    async select(locator, value) {
      await locator.selectOption(value);
      count += 2;
    },
  };
}

/** Spec 3.1 colours (KIT mock-up base.css): green / amber / red text colours of the badges. */
export const STATUS_COLOURS = {
  ok: 'rgb(29, 107, 42)',
  warn: 'rgb(138, 90, 0)',
  bad: 'rgb(170, 17, 17)',
};

/** Assert a status badge shows a text label AND a colour (spec 3.1 Output rule). */
export async function expectStatusBadge(badge, text, colour) {
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText(text);
  await expect(badge).toHaveCSS('color', STATUS_COLOURS[colour]);
}
