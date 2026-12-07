// FR_07-FR_10, FR_12, FR_16, FR_17: the renter booking flow on the Schedule page (Figure 1).
import { test, expect } from '@playwright/test';
import { dayFromToday, login, openScheduleTomorrow, resetDemo, slot } from './helpers.js';

test.beforeEach(async ({ baseURL }) => {
  await resetDemo(baseURL);
});

test('FR_08: full booking flow - pick a slot, see the eligibility check and the 5-minute hold, add a CFI, confirm', async ({ page }) => {
  const tomorrow = dayFromToday(1);
  await login(page, 'pat');
  await openScheduleTomorrow(page);

  // FR_07: the day grid shows existing bookings and maintenance blocks.
  await expect(slot(page, 'N12345', tomorrow, '10:00')).toHaveClass(/\bmine\b/); // Pat's own seeded booking
  await expect(slot(page, 'N67890', tomorrow, '14:00')).toHaveClass(/\bbooked\b/); // Jordan's booking
  await expect(slot(page, 'N24680', tomorrow, '08:00')).toHaveClass(/\bmaint\b/); // maintenance block

  // FR_10: selecting an open slot holds it for 5 minutes, with a countdown.
  await slot(page, 'N12345', tomorrow, '14:00').click();
  const panel = page.locator('#booking-panel');
  await expect(panel.locator('#bp-aircraft')).toHaveValue(/.+/);
  await expect(panel.locator('#bp-aircraft option:checked')).toContainText('N12345');
  await expect(panel.locator('#bp-start-date')).toHaveValue(tomorrow);
  await expect(panel.locator('#bp-start-time')).toHaveValue('14:00');
  await expect(panel.locator('#bp-end-time')).toHaveValue('15:00');
  await expect(panel.locator('#hold-timer')).toHaveText(/(5:00|4:[0-5]\d)/);
  await expect(slot(page, 'N12345', tomorrow, '14:00')).toHaveClass(/\bselected\b/);

  // FR_08: times are chosen from drop-downs in 30-minute steps.
  const times = await panel.locator('#bp-end-time option').evaluateAll((opts) => opts.map((o) => o.value));
  expect(times.length).toBeGreaterThan(0);
  for (const t of times) expect(t).toMatch(/^\d\d:(00|30)$/);
  await panel.locator('#bp-end-time').selectOption('16:00');

  // FR_16: the eligibility check lists each item, all passing for Pat.
  const checks = panel.locator('#eligibility li');
  await expect(checks.filter({ hasText: 'Medical' })).toHaveClass(/\bok\b/);
  await expect(checks.filter({ hasText: 'Flight review' })).toHaveClass(/\bok\b/);
  await expect(checks.filter({ hasText: '90-day' })).toHaveClass(/\bok\b/);
  await expect(checks.filter({ hasText: /Airworth/ })).toHaveClass(/\bok\b/);
  await expect(panel.locator('#bp-message')).toContainText('N12345 is available and you are eligible');

  // FR_12: add an available CFI.
  await panel.locator('#bp-cfi').selectOption({ label: 'Casey Instructor' });

  await panel.getByRole('button', { name: 'Confirm Booking' }).click();

  // Spec 3.1: every completed action shows a confirmation.
  const flash = page.getByRole('status');
  await expect(flash).toContainText('Booking confirmed');
  await expect(flash).toContainText('N12345');
  await expect(slot(page, 'N12345', tomorrow, '15:30')).toHaveClass(/\bmine\b/);

  // The booking is in My Bookings with the CFI.
  await page.locator('#menu').getByRole('link', { name: 'My Bookings' }).click();
  const row = page.locator('#bookings-table tr', { hasText: `${tomorrow} 14:00` }).filter({ hasText: 'N12345' });
  await expect(row).toContainText('16:00');
  await expect(row).toContainText('Casey Instructor');
  await expect(row).toContainText('Confirmed');
});

test('FR_17: a blocked booking shows what was blocked, why with the regulation, and what to do next (endorsement, 14 CFR 61.31)', async ({ page }) => {
  const tomorrow = dayFromToday(1);
  await login(page, 'riley');
  await openScheduleTomorrow(page);
  await slot(page, 'N13579', tomorrow, '10:00').click();

  const panel = page.locator('#booking-panel');
  await expect(panel.locator('#eligibility li', { hasText: /Tailwheel/i })).toHaveClass(/\bbad\b/);
  const msg = panel.locator('#bp-message');
  await expect(msg).toHaveAttribute('role', 'alert');
  await expect(msg).toContainText('Booking blocked');
  await expect(msg).toContainText('N13579'); // what
  await expect(msg).toContainText(/tailwheel/i); // why
  await expect(msg).toContainText('14 CFR 61.31'); // regulation
  await expect(msg).toContainText('My Credentials'); // what to do next
  await expect(panel.getByRole('button', { name: 'Confirm Booking' })).toBeDisabled();
});

test('FR_17: an expired medical blocks every aircraft with 14 CFR 61.23 and a next step', async ({ page }) => {
  const tomorrow = dayFromToday(1);
  await login(page, 'sam');
  await openScheduleTomorrow(page);
  await slot(page, 'N12345', tomorrow, '14:00').click();

  const panel = page.locator('#booking-panel');
  await expect(panel.locator('#eligibility li', { hasText: 'Medical' })).toHaveClass(/\bbad\b/);
  const msg = panel.locator('#bp-message');
  await expect(msg).toContainText('Booking blocked');
  await expect(msg).toContainText('N12345');
  await expect(msg).toContainText(/medical/i);
  await expect(msg).toContainText('14 CFR 61.23');
  await expect(msg).toContainText(/My Credentials|upload/i);
  await expect(panel.getByRole('button', { name: 'Confirm Booking' })).toBeDisabled();
});

test('FR_09 / QR_01: a grounded aircraft and a maintenance block cannot be selected on the schedule', async ({ page }) => {
  const tomorrow = dayFromToday(1);
  await login(page, 'pat');
  await openScheduleTomorrow(page);

  const grounded = slot(page, 'N55555', tomorrow, '10:00');
  await expect(grounded).toHaveClass(/\bgrounded\b/);
  await expect(grounded).toHaveAttribute('aria-disabled', 'true');
  const maint = slot(page, 'N24680', tomorrow, '09:00');
  await expect(maint).toHaveAttribute('aria-disabled', 'true');

  await grounded.click({ force: true });
  await expect(page.locator('#hold-timer')).toBeHidden();
  await expect(page.locator('#booking-panel').getByRole('button', { name: 'Confirm Booking' })).toBeDisabled();
  // The column header says why, as text (not colour alone).
  await expect(page.locator('#schedule-grid th[data-tail="N55555"]')).toContainText('Grounded');
});
