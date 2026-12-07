// Spec 3.1 Output rule: aircraft and credential status is always a text label plus a colour
// (green = Airworthy/Approved, amber = Due soon/Pending, red = Grounded/Expired/Not on file).
import { test, expect } from '@playwright/test';
import { STATUS_COLOURS, expectStatusBadge, login, resetDemo } from './helpers.js';

test.beforeEach(async ({ baseURL }) => {
  await resetDemo(baseURL);
});

/** Every status badge on the page has a non-empty text label and one of the three status colours. */
async function expectEveryBadgeHasTextAndColour(page) {
  const badges = page.locator('.badge');
  const n = await badges.count();
  expect(n).toBeGreaterThan(0);
  const colours = Object.values(STATUS_COLOURS);
  for (let i = 0; i < n; i++) {
    const b = badges.nth(i);
    const text = (await b.innerText()).trim();
    expect(text.length, `badge ${i} has a text label`).toBeGreaterThan(0);
    const colour = await b.evaluate((el) => getComputedStyle(el).color);
    expect(colours, `badge "${text}" uses a status colour`).toContain(colour);
  }
}

test('Spec 3.1 / FR_03: the fleet list shows Airworthy in green and Grounded in red, as text and colour', async ({ page }) => {
  await login(page, 'pat');
  await page.locator('#menu').getByRole('link', { name: 'Fleet' }).click();
  await expectStatusBadge(page.locator('#fleet-table tr[data-tail="N12345"] .badge'), 'Airworthy', 'ok');
  await expectStatusBadge(page.locator('#fleet-table tr[data-tail="N55555"] .badge'), 'Grounded', 'bad');
  await expect(page.locator('#fleet-table tr[data-tail="N55555"]')).toContainText('Left mag rough');
  await expectEveryBadgeHasTextAndColour(page);
});

test('Spec 3.1 / FR_05: the aircraft details page labels every maintenance item with text and colour', async ({ page }) => {
  await login(page, 'pat');
  await page.locator('#fleet-table tr[data-tail="N77001"]').getByRole('link', { name: 'N77001' }).click();
  await expect(page.locator('h1')).toContainText('N77001');
  // Annual due in 2 days -> Due soon (amber).
  await expectStatusBadge(page.locator('#maintenance-table tr[data-item="annual"] .badge'), 'Due soon', 'warn');
  await expectStatusBadge(page.locator('#maintenance-table tr[data-item="elt"] .badge'), 'OK', 'ok');
  await expectEveryBadgeHasTextAndColour(page);
});

test('Spec 3.1 / FR_14 / FR_15: credentials show Pending in amber and Expired in red, as text and colour', async ({ page }) => {
  await login(page, 'riley');
  await page.locator('#menu').getByRole('link', { name: 'My Credentials' }).click();
  await expectStatusBadge(page.locator('#credentials-table tr[data-item="tailwheel"] .badge'), /Pending/, 'warn');
  await expectStatusBadge(page.locator('#credentials-table tr[data-item="medical"] .badge'), 'Current', 'ok');
  await expectEveryBadgeHasTextAndColour(page);

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible(); // wait for the logout to finish (D-100)
  await login(page, 'sam');
  await page.locator('#menu').getByRole('link', { name: 'My Credentials' }).click();
  await expectStatusBadge(page.locator('#credentials-table tr[data-item="medical"] .badge'), 'Expired', 'bad');
  await expectStatusBadge(page.locator('#credentials-table tr[data-item="tailwheel"] .badge'), 'Not on file', 'bad');
  await expectEveryBadgeHasTextAndColour(page);
});
