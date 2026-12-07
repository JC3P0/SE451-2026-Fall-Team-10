// FR_09, FR_10, FR_11, QR_02 with two users at once (KIT DEMO_PLAN.md §3 step 4):
// window 1 Pat, window 2 Jordan, same aircraft and time. Pat books (5-minute hold timer),
// Jordan is offered standby and accepts, Pat cancels -> Jordan's booking confirms automatically.
import { test, expect } from '@playwright/test';
import { dayFromToday, login, openScheduleTomorrow, resetDemo, slot } from './helpers.js';

test.beforeEach(async ({ baseURL }) => {
  await resetDemo(baseURL);
});

test('FR_09: two renters at once - Pat books, Jordan takes standby, Pat cancels and Jordan is confirmed automatically', async ({ browser }) => {
  const tomorrow = dayFromToday(1);
  const patCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const jordanCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pat = await patCtx.newPage();
  const jordan = await jordanCtx.newPage();
  try {
    await login(pat, 'pat');
    await login(jordan, 'jordan');
    await openScheduleTomorrow(pat);
    await openScheduleTomorrow(jordan);

    // Pat selects N67890 tomorrow 10:00 (held for 5 minutes) while Jordan's page is open.
    await slot(pat, 'N67890', tomorrow, '10:00').click();
    await expect(pat.locator('#hold-timer')).toHaveText(/(5:00|4:[0-5]\d)/);

    // FR_10: while Pat holds it, Jordan cannot take the same slot; the message says why and what to do.
    await slot(jordan, 'N67890', tomorrow, '10:00').click();
    const jMsg = jordan.locator('#bp-message');
    await expect(jMsg).toContainText(/held/i);
    await expect(jMsg).toContainText('N67890');
    await expect(jordan.locator('#booking-panel').getByRole('button', { name: 'Confirm Booking' })).toBeDisabled();

    // Pat confirms.
    await pat.locator('#booking-panel').getByRole('button', { name: 'Confirm Booking' }).click();
    await expect(pat.getByRole('status')).toContainText('Booking confirmed');

    // FR_09: Jordan refreshes the schedule, sees the slot booked and is offered standby.
    await jordan.reload();
    await expect(jordan.locator('#schedule-date')).toHaveAttribute('data-date', tomorrow);
    const taken = slot(jordan, 'N67890', tomorrow, '10:00');
    await expect(taken).toHaveClass(/\bbooked\b/);
    await taken.click();
    await expect(jordan.locator('#bp-message')).toContainText(/already booked/i);
    await jordan.locator('#booking-panel').getByRole('button', { name: 'Request Standby' }).click();
    await expect(jordan.getByRole('status')).toContainText(/standby/i);

    await jordan.locator('#menu').getByRole('link', { name: 'My Bookings' }).click();
    const jRow = jordan.locator('#bookings-table tr', { hasText: `${tomorrow} 10:00` }).filter({ hasText: 'N67890' });
    await expect(jRow).toContainText('Standby');

    // FR_11: Pat cancels her booking (with a confirmation step) ...
    await pat.locator('#menu').getByRole('link', { name: 'My Bookings' }).click();
    const pRow = pat.locator('#bookings-table tr', { hasText: `${tomorrow} 10:00` }).filter({ hasText: 'N67890' });
    await pRow.getByRole('button', { name: 'Cancel booking' }).click();
    await pat.getByRole('button', { name: 'Yes, cancel it' }).click();
    await expect(pat.getByRole('status')).toContainText(/cancelled/i);
    await expect(pRow).toContainText('Cancelled');

    // ... and Jordan's standby request is confirmed automatically (FR_09).
    await jordan.reload();
    await expect(jRow).toContainText('Confirmed');
    await jordan.locator('#menu').getByRole('link', { name: 'Schedule' }).click();
    await jordan.getByRole('button', { name: /Next day/ }).click();
    await expect(slot(jordan, 'N67890', tomorrow, '10:00')).toHaveClass(/\bmine\b/);
  } finally {
    await patCtx.close();
    await jordanCtx.close();
  }
});
