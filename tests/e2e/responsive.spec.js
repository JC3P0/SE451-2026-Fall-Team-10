// Spec 3.1 Screen format: pages are usable from 360 px (phone) to 1920 px (desktop) wide;
// on a phone, two-column layouts stack vertically.
import { test, expect } from '@playwright/test';
import { login, resetDemo } from './helpers.js';

test.beforeEach(async ({ baseURL }) => {
  await resetDemo(baseURL);
});

const RENTER_PAGES = [
  ['Fleet', '/fleet.html'],
  ['Schedule (booking page)', '/schedule.html'],
  ['My Bookings', '/bookings.html'],
  ['My Credentials', '/credentials.html'],
  ['Aircraft details', null], // opened from the fleet list
];

async function openPage(page, path) {
  if (path) await page.goto(path);
  else {
    await page.goto('/fleet.html');
    await page.locator('#fleet-table tr[data-tail="N12345"]').getByRole('link', { name: 'N12345' }).click();
  }
  await expect(page.locator('h1')).toBeVisible();
}

async function horizontalOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

for (const width of [360, 1920]) {
  test(`Spec 3.1: renter pages have no horizontal page scroll at ${width} px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 360 ? 740 : 1080 });
    await login(page, 'pat');
    for (const [name, path] of RENTER_PAGES) {
      await openPage(page, path);
      expect(await horizontalOverflow(page), `${name} at ${width} px`).toBeLessThanOrEqual(0);
      await expect(page.locator('#menu')).toBeVisible();
    }
  });
}

test('Spec 3.1: at 360 px the two-column pages stack vertically (schedule + booking panel, aircraft details)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await login(page, 'pat');

  await page.goto('/schedule.html');
  const grid = await page.locator('#schedule-box').boundingBox();
  const panel = await page.locator('#booking-panel').boundingBox();
  expect(panel.y, 'booking panel is below the schedule').toBeGreaterThanOrEqual(grid.y + grid.height - 1);

  await openPage(page, null);
  const left = await page.locator('#aircraft-summary').boundingBox();
  const right = await page.locator('#maintenance-box').boundingBox();
  expect(right.y, 'maintenance summary is below the aircraft summary').toBeGreaterThanOrEqual(left.y + left.height - 1);
});

test('Spec 3.1: at 1920 px the booking page shows the schedule and the booking panel side by side', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await login(page, 'pat');
  await page.goto('/schedule.html');
  const grid = await page.locator('#schedule-box').boundingBox();
  const panel = await page.locator('#booking-panel').boundingBox();
  expect(panel.x).toBeGreaterThanOrEqual(grid.x + grid.width - 1);
});

test('Spec 3.1: CFI, Mechanic and Administrator pages have no horizontal page scroll at 360 px wide', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const pages = { cfi: ['/reviews.html', '/bookings.html'], mechanic: ['/maintenance.html', '/squawks.html'], admin: ['/users.html', '/aircraft-admin.html'] };
  for (const [who, paths] of Object.entries(pages)) {
    await login(page, who);
    for (const path of paths) {
      await page.goto(path);
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.locator('main table').first()).toBeVisible();
      expect(await horizontalOverflow(page), `${path} at 360 px`).toBeLessThanOrEqual(0);
    }
    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
  }
});
