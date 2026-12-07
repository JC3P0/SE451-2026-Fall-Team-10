// Demo tools and Outbox pages (KIT DEMO_PLAN.md §1; development aid, not a spec requirement).
// They make the time-based requirements visible: FR_10, FR_18, FR_20, FR_23, FR_24.
import { test, expect } from '@playwright/test';
import { dayFromToday, login, resetDemo } from './helpers.js';

test.beforeEach(async ({ baseURL }) => {
  await resetDemo(baseURL);
});

async function openDemo(page) {
  await page.locator('footer').getByRole('link', { name: 'Demo tools' }).click();
  await expect(page.locator('h1')).toHaveText('Demo tools');
}

test('Demo tools: linked from the footer of every page; shows the simulated date', async ({ page }) => {
  await login(page, 'pat');
  for (const path of ['/fleet.html', '/schedule.html', '/bookings.html', '/credentials.html']) {
    await page.goto(path);
    await expect(page.locator('footer').getByRole('link', { name: 'Demo tools' })).toBeVisible();
    await expect(page.locator('footer').getByRole('link', { name: 'Outbox' })).toBeVisible();
  }
  await openDemo(page);
  await expect(page.locator('#sim-now')).toHaveAttribute('data-date', dayFromToday(0));
  await expect(page.locator('#sim-offset')).toContainText('real time');
});

test('FR_18 via Demo tools: +1 day sends Taylor\'s 30-day flight review reminder, shown in the Outbox', async ({ page }) => {
  await login(page, 'admin');
  await openDemo(page);
  await page.getByRole('button', { name: '+1 day' }).click();
  await expect(page.getByRole('status')).toContainText('Simulated time is now');
  await expect(page.getByRole('status')).toContainText(/1 reminder/);
  await expect(page.locator('#sim-now')).toHaveAttribute('data-date', dayFromToday(1));
  await expect(page.locator('#sim-offset')).toContainText('+1 day');

  await page.locator('footer').getByRole('link', { name: 'Outbox' }).click();
  await expect(page.locator('h1')).toHaveText('Outbox');
  const row = page.locator('#outbox-table tr', { hasText: 'taylor@aero.test' });
  await expect(row).toContainText('FR_18');
  await expect(row).toContainText(/Flight review/i);

  // Back to real time.
  await openDemo(page);
  await page.getByRole('button', { name: 'Reset to real time' }).click();
  await expect(page.locator('#sim-now')).toHaveAttribute('data-date', dayFromToday(0));
  await expect(page.locator('#sim-offset')).toContainText('real time');
});

test('FR_20 / FR_24 via Demo tools: after +3 days N77001\'s annual has passed, it is grounded and Pat is notified', async ({ page }) => {
  await login(page, 'admin');
  await openDemo(page);
  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: '+1 day' }).click();
    await expect(page.locator('#sim-now')).toHaveAttribute('data-date', dayFromToday(i + 1));
  }
  await page.locator('#menu').getByRole('link', { name: 'Fleet' }).click();
  await expect(page.locator('#fleet-table tr[data-tail="N77001"] .badge')).toHaveText('Grounded');
  await expect(page.locator('#fleet-table tr[data-tail="N77001"]')).toContainText(/Annual inspection overdue/);

  await page.locator('footer').getByRole('link', { name: 'Outbox' }).click();
  await page.getByLabel('Requirement').selectOption('FR_24');
  const row = page.locator('#outbox-table tr', { hasText: 'pat@aero.test' }).filter({ hasText: 'N77001' });
  await expect(row).toHaveCount(1);
  await expect(page.locator('#outbox-table tbody tr').filter({ hasNotText: 'FR_24' })).toHaveCount(0);
});

test('FR_23: a squawk reported by a renter appears in the Outbox as an email to the mechanic', async ({ page }) => {
  await login(page, 'jordan');
  await page.locator('#fleet-table tr[data-tail="N12345"]').getByRole('link', { name: 'N12345' }).click();
  await page.getByLabel(/Report a squawk/).fill('Nose strut low');
  await page.getByRole('button', { name: 'Report a Squawk' }).click();
  await expect(page.getByRole('status')).toContainText('The mechanics have been emailed');
  await expect(page.locator('#squawk-table')).toContainText('Nose strut low');

  await page.locator('footer').getByRole('link', { name: 'Outbox' }).click();
  const row = page.locator('#outbox-table tr', { hasText: 'mechanic@aero.test' });
  await expect(row).toContainText('FR_23');
  await expect(row).toContainText('N12345');
  await expect(row).toContainText('Nose strut low');
});

test('Demo tools: Run daily jobs now and Reset demo data (with a confirmation step) work', async ({ page }) => {
  await login(page, 'pat');
  await openDemo(page);
  await page.getByRole('button', { name: 'Run daily jobs now' }).click();
  await expect(page.getByRole('status')).toContainText('Daily jobs ran');

  await page.getByRole('button', { name: 'Reset demo data' }).click();
  await page.getByRole('button', { name: 'Yes, reset all data' }).click();
  // Reset recreates every account, so the user is logged out and sees the login page.
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Demo data was reset');
});
