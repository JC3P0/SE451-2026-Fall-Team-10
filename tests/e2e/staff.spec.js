// CFI, Mechanic and Administrator pages (spec Table 1): FR_02, FR_05-FR_07, FR_09, FR_12, FR_14,
// FR_19, FR_22-FR_25, QR_01. Written before the pages (Phase 3 step 3).
import { test, expect } from '@playwright/test';
import { ACCOUNTS, MENUS, PASSWORD, dayFromToday, login, openScheduleTomorrow, resetDemo, slot } from './helpers.js';

test.beforeEach(async ({ baseURL }) => {
  await resetDemo(baseURL);
});

const menu = (page, name) => page.locator('#menu').getByRole('link', { name, exact: true });

// A tiny valid PNG (1x1) for upload tests.
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000' +
  '1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

// ------------------------------------------------------------------ CFI

test('FR_14: a CFI approves a pending endorsement with a certificate number; then the renter can book', async ({ page }) => {
  await login(page, 'cfi');
  await menu(page, 'Endorsement Reviews').click();
  const row = page.locator('#reviews-table tr[data-endorsement-id]', { hasText: 'Riley Student' });
  await expect(row).toContainText(/Tailwheel/i);
  await expect(row.getByRole('link', { name: 'Open uploaded file' })).toBeVisible(); // the uploaded file (D-101)

  // Without a certificate number: blocked, with why and what to do next.
  await row.getByLabel('CFI certificate number').fill('');
  await row.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('alert')).toContainText(/certificate number/i);
  await expect(page.getByRole('alert')).toContainText('What you can do next');

  await row.getByLabel('CFI certificate number').fill('3456789CFI');
  await row.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('status')).toContainText(/approved/i);
  await expect(page.locator('#reviews-table tr[data-endorsement-id]', { hasText: 'Riley Student' })).toHaveCount(0);

  // Riley can now book the tailwheel aircraft (FR_14, FR_16).
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
  await login(page, 'riley');
  await openScheduleTomorrow(page);
  await slot(page, 'N13579', dayFromToday(1), '10:00').click();
  await expect(page.locator('#bp-message')).toContainText('N13579 is available and you are eligible');
  await page.locator('#booking-panel').getByRole('button', { name: 'Confirm Booking' }).click();
  await expect(page.getByRole('status')).toContainText('Booking confirmed');
});

test('FR_14: a CFI can reject an upload with a note', async ({ page }) => {
  await login(page, 'cfi');
  await menu(page, 'Endorsement Reviews').click();
  const row = page.locator('#reviews-table tr[data-endorsement-id]', { hasText: 'Riley Student' });
  await row.getByLabel('Note to the pilot (optional)').fill('Signature missing');
  await row.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByRole('status')).toContainText(/rejected/i);
  await expect(page.locator('#reviews-table')).toContainText(/No endorsements are waiting/i);
});

test('FR_12: a CFI sees the bookings a renter added them to under My Bookings', async ({ page }) => {
  await login(page, 'cfi');
  await menu(page, 'My Bookings').click();
  const row = page.locator('#bookings-table tr', { hasText: `${dayFromToday(2)} 09:00` });
  await expect(row).toContainText('N67890');
  await expect(row).toContainText('Pat Pilot');
});

// ------------------------------------------------------------------ Mechanic

test('FR_19 / FR_24 / QR_01: a Mechanic grounds an aircraft (renters notified, it cannot be booked) and returns it to service', async ({ page }) => {
  await login(page, 'mechanic');
  await menu(page, 'Maintenance').click();
  await page.getByLabel('Aircraft', { exact: true }).selectOption({ label: 'N12345 - Cessna 172S' });
  await expect(page.locator('#ac-status .badge')).toHaveText('Airworthy');

  // A reason is required.
  await page.getByRole('button', { name: 'Ground aircraft' }).click();
  await expect(page.getByRole('alert')).toContainText(/reason/i);

  await page.getByLabel('Reason for grounding').fill('Flat tire on left main');
  await page.getByRole('button', { name: 'Ground aircraft' }).click();
  await expect(page.getByRole('status')).toContainText('N12345 is grounded');
  await expect(page.getByRole('status')).toContainText(/notified/);
  await expect(page.locator('#ac-status .badge')).toHaveText('Grounded');

  await menu(page, 'Fleet').click();
  await expect(page.locator('#fleet-table tr[data-tail="N12345"] .badge')).toHaveText('Grounded');

  await menu(page, 'Maintenance').click();
  await page.getByLabel('Aircraft', { exact: true }).selectOption({ label: 'N12345 - Cessna 172S' });
  await page.getByRole('button', { name: 'Return to service' }).click();
  await expect(page.getByRole('status')).toContainText('returned to service');
  await expect(page.locator('#ac-status .badge')).toHaveText('Airworthy');
});

test('FR_05: a Mechanic records inspection due dates and the last 100-hour Hobbs with pickers', async ({ page }) => {
  await login(page, 'mechanic');
  await menu(page, 'Maintenance').click();
  await page.getByLabel('Aircraft', { exact: true }).selectOption({ label: 'N77001 - Cessna 172N' });
  const newAnnual = dayFromToday(365);
  await expect(page.getByLabel('Annual inspection due')).toHaveAttribute('type', 'date');
  await page.getByLabel('Annual inspection due').fill(newAnnual);
  await page.getByLabel('Last 100-hour inspection (Hobbs)').fill('5500.0');
  await page.getByRole('button', { name: 'Save maintenance data' }).click();
  await expect(page.getByRole('status')).toContainText('Maintenance data for N77001 was saved');
  await expect(page.locator('#maintenance-table tr[data-item="annual"]')).toContainText(newAnnual);
  await expect(page.locator('#maintenance-table tr[data-item="annual"] .badge')).toHaveText('OK');

  // A 100-hour Hobbs above the current Hobbs is refused with the reason.
  await page.getByLabel('Last 100-hour inspection (Hobbs)').fill('99999');
  await page.getByRole('button', { name: 'Save maintenance data' }).click();
  await expect(page.getByRole('alert')).toContainText(/Hobbs/);
});

test('FR_07 / FR_09: a Mechanic adds a maintenance block (30-minute pickers) and renters cannot select it', async ({ page }) => {
  const tomorrow = dayFromToday(1);
  await login(page, 'mechanic');
  await menu(page, 'Maintenance').click();
  await page.getByLabel('Aircraft', { exact: true }).selectOption({ label: 'N12345 - Cessna 172S' });
  await page.getByLabel('Block start date').fill(tomorrow);
  const times = await page.getByLabel('Block start time').locator('option').evaluateAll((o) => o.map((x) => x.value));
  for (const t of times) expect(t).toMatch(/^\d\d:(00|30)$/);
  await page.getByLabel('Block start time').selectOption('14:00');
  await page.getByLabel('Block end date').fill(tomorrow);
  await page.getByLabel('Block end time').selectOption('16:00');
  await page.getByLabel('Block reason').fill('Avionics check');
  await page.getByRole('button', { name: 'Add maintenance block' }).click();
  await expect(page.getByRole('status')).toContainText('Maintenance block saved for N12345');

  // Over a confirmed booking: refused, says which booking (QR_02).
  await page.getByLabel('Block start time').selectOption('10:00');
  await page.getByLabel('Block end time').selectOption('11:00');
  await page.getByRole('button', { name: 'Add maintenance block' }).click();
  await expect(page.getByRole('alert')).toContainText(/booked/i);

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
  await login(page, 'pat');
  await openScheduleTomorrow(page);
  await expect(slot(page, 'N12345', tomorrow, '14:00')).toHaveClass(/\bmaint\b/);
  await expect(slot(page, 'N12345', tomorrow, '15:30')).toHaveAttribute('aria-disabled', 'true');
});

test('FR_06: logbook scans are listed and uploaded on the Maintenance page; renters do not see them', async ({ page }) => {
  await login(page, 'mechanic');
  await menu(page, 'Maintenance').click();
  await page.getByLabel('Aircraft', { exact: true }).selectOption({ label: 'N12345 - Cessna 172S' });
  await expect(page.locator('#logbook-list')).toContainText('N12345-airframe-log-p1.png');
  await page.getByLabel(/Logbook scan/).setInputFiles({ name: 'annual-2026.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Upload scan' }).click();
  await expect(page.getByRole('status')).toContainText('annual-2026.png');
  await expect(page.locator('#logbook-list')).toContainText('annual-2026.png');

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
  await login(page, 'pat');
  await page.locator('#fleet-table tr[data-tail="N12345"]').getByRole('link', { name: 'N12345' }).click();
  await expect(page.locator('#maintenance-table')).toBeVisible();
  await expect(page.locator('#logbook-box')).toHaveCount(0);
  await expect(page.getByText('annual-2026.png')).toHaveCount(0);
});

test('FR_22 / FR_23: the Squawks page lists every open squawk across the fleet', async ({ page }) => {
  await login(page, 'mechanic');
  await menu(page, 'Squawks').click();
  const row = page.locator('#squawks-table tr', { hasText: 'Left mag rough' });
  await expect(row).toContainText('N55555');
  await expect(row).toContainText('Jordan Pilot');
  await expect(row.locator('.badge')).toHaveText('Open');
});

// ------------------------------------------------------------------ Administrator

test('FR_02: an Administrator creates a Renter Pilot (exactly four roles to choose from); the new user can log in', async ({ page }) => {
  await login(page, 'admin');
  await menu(page, 'Users').click();
  await expect(page.locator('#users-table')).toContainText('pat@aero.test');
  const roles = await page.getByLabel('Role').locator('option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean));
  expect(roles).toEqual(['Renter Pilot', 'CFI', 'Mechanic', 'Administrator']);

  await page.getByLabel('Name').fill('Morgan New');
  await page.getByLabel('Email').fill('morgan@aero.test');
  await page.getByLabel('Password').fill('newpass456');
  await page.getByLabel('Role').selectOption('Renter Pilot');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('status')).toContainText('Account created for Morgan New (Renter Pilot)');
  await expect(page.locator('#users-table')).toContainText('morgan@aero.test');

  // Same email again: refused with the reason.
  await page.getByLabel('Name').fill('Morgan Again');
  await page.getByLabel('Email').fill('MORGAN@aero.test');
  await page.getByLabel('Password').fill('x');
  await page.getByLabel('Role').selectOption('CFI');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert')).toContainText('already exists');

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
  await page.getByLabel('Email').fill('morgan@aero.test');
  await page.getByLabel('Password').fill('newpass456');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.locator('#whoami')).toContainText('Morgan New (Renter Pilot)');
  await expect(page.locator('#menu a')).toHaveText(MENUS['Renter Pilot']);
});

test('FR_25: an Administrator adds, edits (rate, endorsements) and removes an aircraft', async ({ page }) => {
  await login(page, 'admin');
  await menu(page, 'Aircraft & Rates').click();
  const add = page.locator('#add-form');
  await add.getByLabel('Tail number').fill('N90210');
  await add.getByLabel('Make and model').fill('Cessna 172R');
  await add.getByLabel('Hourly rate ($/hr)').fill('145');
  await add.getByLabel('Current Hobbs').fill('1000.0');
  await add.getByLabel('Last 100-hour inspection (Hobbs)').fill('980.0');
  await add.getByLabel('Annual inspection due').fill(dayFromToday(200));
  await add.getByRole('button', { name: 'Add aircraft' }).click();
  await expect(page.getByRole('status')).toContainText('N90210 was added to the fleet');
  const row = page.locator('#aircraft-table tr[data-tail="N90210"]');
  await expect(row).toContainText('$145.00/hr');
  await expect(row.locator('.badge')).toHaveText('Airworthy');

  await row.getByRole('button', { name: 'Edit' }).click();
  const edit = page.locator('#edit-form');
  await edit.getByLabel('Hourly rate ($/hr)').fill('152.50');
  await edit.getByLabel('Tailwheel').check();
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toContainText('N90210 was updated');
  await expect(row).toContainText('$152.50/hr');
  await expect(row).toContainText('Tailwheel');

  await menu(page, 'Fleet').click();
  await expect(page.locator('#fleet-table tr[data-tail="N90210"]')).toContainText('$152.50/hr');

  await menu(page, 'Aircraft & Rates').click();
  await page.locator('#aircraft-table tr[data-tail="N90210"]').getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Yes, remove it' }).click();
  await expect(page.getByRole('status')).toContainText('N90210 was removed from the fleet');
  await expect(page.locator('#aircraft-table tr[data-tail="N90210"]')).toHaveCount(0);

  // An aircraft with future bookings cannot be removed; the message says why and what to do.
  await page.locator('#aircraft-table tr[data-tail="N67890"]').getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Yes, remove it' }).click();
  await expect(page.getByRole('alert')).toContainText('N67890');
  await expect(page.getByRole('alert')).toContainText('What you can do next');
});

test('FR_19: an Administrator can add maintenance blocks but has no Ground / Return to service controls', async ({ page }) => {
  await login(page, 'admin');
  await menu(page, 'Aircraft & Rates').click();
  await page.locator('#aircraft-table tr[data-tail="N12345"]').getByRole('link', { name: 'Maintenance' }).click();
  await expect(page.locator('h1')).toContainText('Maintenance');
  await expect(page.getByRole('button', { name: 'Add maintenance block' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ground aircraft' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Return to service' })).toHaveCount(0);
  await expect(page.locator('#menu a')).toHaveText(MENUS.Administrator);
});

test('Table 1: pages outside a role\'s menu explain that they are not available', async ({ page }) => {
  await login(page, 'pat');
  await page.goto('/users.html');
  await expect(page.getByRole('alert')).toContainText('not available to the Renter Pilot role');
  expect(ACCOUNTS.pat.role).toBe('Renter Pilot');
  expect(PASSWORD).toBeTruthy();
});
