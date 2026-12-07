// QR_03 Usability fit criterion: "A logged-in renter can reach the Confirm Booking button in 5
// clicks or taps or fewer, on desktop and on phone." Runs in the `desktop` (1280x800) and the
// `phone` (360x740, touch) projects of playwright.config.js. Counting rules: DECISIONS.md D-91.
import { test, expect } from '@playwright/test';
import { clickCounter, dayFromToday, login, resetDemo, slot } from './helpers.js';

const MAX_CLICKS = 5;

test.beforeEach(async ({ baseURL }) => {
  await resetDemo(baseURL);
});

test('QR_03: a logged-in renter reaches the Confirm Booking button in 5 or fewer clicks/taps', async ({ page }, testInfo) => {
  const touch = Boolean(testInfo.project.use.hasTouch);
  const tomorrow = dayFromToday(1);
  await login(page, 'pat'); // "logged-in renter": counting starts on the first page after login
  const user = clickCounter(page, { touch });

  // 1. Open the Schedule from the top menu.
  await user.click(page.locator('#menu').getByRole('link', { name: 'Schedule' }));
  // 2. Move to tomorrow (so the result does not depend on the time of day the test runs).
  await user.click(page.getByRole('button', { name: /Next day/ }));
  await expect(page.locator('#schedule-date')).toHaveAttribute('data-date', tomorrow);
  // 3. Pick an open slot: aircraft, start and a default 1-hour end are filled in and held.
  const open = slot(page, 'N12345', tomorrow, '14:00');
  await open.scrollIntoViewIfNeeded();
  await user.click(open);

  const confirm = page.locator('#booking-panel').getByRole('button', { name: 'Confirm Booking' });
  await confirm.scrollIntoViewIfNeeded(); // scrolling is not a click or tap
  await expect(confirm).toBeVisible();
  await expect(confirm).toBeEnabled();

  const clicks = user.count;
  testInfo.annotations.push({ type: 'QR_03 clicks', description: `${testInfo.project.name}: ${clicks}` });
  console.log(`QR_03 [${testInfo.project.name} ${page.viewportSize().width}x${page.viewportSize().height}]: Confirm Booking reached in ${clicks} click(s)/tap(s) (limit ${MAX_CLICKS}).`);
  expect(clicks).toBeLessThanOrEqual(MAX_CLICKS);

  // And the button really books (confirmation shown, spec 3.1).
  if (touch) await confirm.tap();
  else await confirm.click();
  await expect(page.getByRole('status')).toContainText('Booking confirmed');
});
