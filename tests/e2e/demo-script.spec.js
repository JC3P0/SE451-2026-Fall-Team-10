// KIT DEMO_PLAN.md §3 — the live demo script, followed step by step in the browser, with two
// windows (two browser contexts) like the recorded video. Steps 1-4 and 6 run on the shared
// test server; step 5 (stop the server, start it again, data is still there) runs its own
// server process on a temporary database file.
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MENUS, dayFromToday, login, openScheduleTomorrow, resetDemo, slot } from './helpers.js';

const menu = (page, name) => page.locator('#menu').getByRole('link', { name, exact: true });
async function logout(page) {
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
}

test('DEMO_PLAN §3 steps 1-4 and 6: the live demo script works end to end in the browser', async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  await resetDemo(baseURL);
  const tomorrow = dayFromToday(1);
  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } }); // normal window
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } }); // private window
  const w1 = await ctx1.newPage();
  const w2 = await ctx2.newPage();

  try {
    await test.step('1. Login and roles (FR_01, FR_02, Table 1)', async () => {
      await login(w1, 'admin');
      await expect(w1.locator('#menu a')).toHaveText(MENUS.Administrator);
      await menu(w1, 'Users').click();
      await expect(w1.locator('#users-table')).toContainText('pat@aero.test'); // page loaded
      const roles = await w1.getByLabel('Role').locator('option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean));
      expect(roles).toEqual(['Renter Pilot', 'CFI', 'Mechanic', 'Administrator']);
      await w1.getByLabel('Name').fill('Drew Demo');
      await w1.getByLabel('Email').fill('drew@aero.test');
      await w1.getByLabel('Password').fill('demo1234');
      await w1.getByLabel('Role').selectOption('Renter Pilot');
      await w1.getByRole('button', { name: 'Create account' }).click();
      await expect(w1.getByRole('status')).toContainText('Account created for Drew Demo (Renter Pilot)');
      await logout(w1);
    });

    await test.step('2. Fleet and details (FR_03-FR_06)', async () => {
      await login(w1, 'pat');
      await expect(w1.locator('#menu a')).toHaveText(MENUS['Renter Pilot']);
      await expect(w1.locator('#fleet-table tr[data-tail="N55555"] .badge')).toHaveText('Grounded');
      await w1.locator('#fleet-table tr[data-tail="N55555"]').getByRole('link', { name: 'N55555' }).click();
      await expect(w1.locator('#aircraft-summary .badge')).toHaveText('Grounded');
      await expect(w1.locator('#maintenance-table tr[data-item="annual"]')).toBeVisible();
      await expect(w1.locator('#maintenance-table tr[data-item="hundred_hour"]')).toContainText('hrs');
      await expect(w1.locator('#squawk-table')).toContainText('Left mag rough');
      // Pat cannot open a logbook scan: no link on the page, and the file itself is refused (FR_06).
      await expect(w1.locator('#logbook-box')).toHaveCount(0);
      expect((await w1.request.get('/api/logbook/1/file')).status()).toBe(403);
      await logout(w1);

      await login(w1, 'mechanic');
      await menu(w1, 'Maintenance').click();
      await w1.getByLabel('Aircraft', { exact: true }).selectOption({ label: 'N55555 - Cessna 152' });
      const scan = w1.locator('#logbook-list a').first();
      await expect(scan).toContainText('N55555');
      expect((await w1.request.get(await scan.getAttribute('href'))).status()).toBe(200);
      await logout(w1);
    });

    await test.step('3. Eligibility (FR_13-FR_17): Riley blocked 14 CFR 61.31, CFI approves, Riley books; Sam blocked 14 CFR 61.23', async () => {
      await login(w1, 'riley');
      await openScheduleTomorrow(w1);
      await slot(w1, 'N13579', tomorrow, '10:00').click();
      await expect(w1.locator('#bp-message')).toContainText('14 CFR 61.31');
      await logout(w1);

      await login(w1, 'cfi');
      await menu(w1, 'Endorsement Reviews').click();
      const row = w1.locator('#reviews-table tr[data-endorsement-id]', { hasText: 'Riley Student' });
      await row.getByLabel('CFI certificate number').fill('3456789CFI');
      await row.getByRole('button', { name: 'Approve' }).click();
      await expect(w1.getByRole('status')).toContainText(/approved/i);
      await logout(w1);

      await login(w1, 'riley');
      await openScheduleTomorrow(w1);
      await slot(w1, 'N13579', tomorrow, '10:00').click();
      await expect(w1.locator('#bp-message')).toContainText('N13579 is available and you are eligible');
      await w1.locator('#booking-panel').getByRole('button', { name: 'Confirm Booking' }).click();
      await expect(w1.getByRole('status')).toContainText('Booking confirmed: N13579');
      await logout(w1);

      await login(w1, 'sam');
      await openScheduleTomorrow(w1);
      await slot(w1, 'N67890', tomorrow, '08:00').click();
      await expect(w1.locator('#bp-message')).toContainText('14 CFR 61.23');
      await expect(w1.locator('#booking-panel').getByRole('button', { name: 'Confirm Booking' })).toBeDisabled();
      await logout(w1);
    });

    await test.step('4. Scheduling and standby (FR_07-FR_12, QR_02): two windows, same aircraft and time', async () => {
      await login(w1, 'pat');
      await login(w2, 'jordan');
      await openScheduleTomorrow(w1);
      await openScheduleTomorrow(w2);
      await slot(w1, 'N67890', tomorrow, '10:00').click();
      await expect(w1.locator('#hold-timer')).toHaveText(/(5:00|4:[0-5]\d)/); // the 5-minute hold timer
      await w1.locator('#booking-panel').getByRole('button', { name: 'Confirm Booking' }).click();
      await expect(w1.getByRole('status')).toContainText('Booking confirmed: N67890');

      await w2.reload();
      await slot(w2, 'N67890', tomorrow, '10:00').click();
      await expect(w2.locator('#bp-message')).toContainText(/already booked/i);
      await w2.locator('#booking-panel').getByRole('button', { name: 'Request Standby' }).click();
      await expect(w2.getByRole('status')).toContainText(/standby/i);

      await menu(w1, 'My Bookings').click();
      const patRow = w1.locator('#bookings-table tr', { hasText: `${tomorrow} 10:00` }).filter({ hasText: 'N67890' });
      await patRow.getByRole('button', { name: 'Cancel booking' }).click();
      await w1.getByRole('button', { name: 'Yes, cancel it' }).click();
      await expect(w1.getByRole('status')).toContainText(/1 standby request was confirmed automatically/);

      await menu(w2, 'My Bookings').click();
      await expect(w2.locator('#bookings-table tr', { hasText: `${tomorrow} 10:00` }).filter({ hasText: 'N67890' })).toContainText('Confirmed');

      // Add Casey as CFI to a booking (FR_12): Pat's N12345 booking tomorrow.
      const n12345 = w1.locator('#bookings-table tr', { hasText: `${tomorrow} 10:00` }).filter({ hasText: 'N12345' });
      await n12345.getByRole('button', { name: 'Add CFI' }).click();
      await n12345.locator('select').selectOption({ label: 'Casey Instructor' });
      await n12345.getByRole('button', { name: 'Add CFI' }).last().click();
      await expect(w1.getByRole('status')).toContainText('Casey Instructor was added as CFI');
      await expect(w1.locator('#bookings-table tr', { hasText: `${tomorrow} 10:00` }).filter({ hasText: 'N12345' })).toContainText('Casey Instructor');
    });

    await test.step('6. Airworthiness (FR_19-FR_24, FR_26, QR_01)', async () => {
      // Jordan closes the past booking with the ending Hobbs; the charge appears (FR_21, FR_26).
      const past = w2.locator('#bookings-table tr', { hasText: `${dayFromToday(-1)} 10:00` }).filter({ hasText: 'N12345' });
      await past.getByRole('button', { name: 'Close flight' }).click();
      await past.getByLabel(/Ending Hobbs/).fill('4822.8');
      await past.getByRole('button', { name: 'Close and calculate charge' }).click();
      await expect(w2.getByRole('status')).toContainText('$225.00');
      await expect(w2.locator('#bookings-table tr', { hasText: `${dayFromToday(-1)} 10:00` })).toContainText('$225.00');

      // Jordan reports a squawk; the Outbox shows the email to the mechanic (FR_22, FR_23).
      await menu(w2, 'Fleet').click();
      await w2.locator('#fleet-table tr[data-tail="N12345"]').getByRole('link', { name: 'N12345' }).click();
      await w2.getByLabel(/Report a squawk/).fill('Right brake soft');
      await w2.getByRole('button', { name: 'Report a Squawk' }).click();
      await expect(w2.getByRole('status')).toContainText('The mechanics have been emailed');
      await w2.locator('footer').getByRole('link', { name: 'Outbox' }).click();
      await expect(w2.locator('#outbox-table tr', { hasText: 'Right brake soft' })).toContainText('mechanic@aero.test');

      // Mechanic grounds N12345 (window 1); renters with future bookings are notified (FR_19, FR_24).
      await logout(w1);
      await login(w1, 'mechanic');
      await menu(w1, 'Maintenance').click();
      await w1.getByLabel('Aircraft', { exact: true }).selectOption({ label: 'N12345 - Cessna 172S' });
      await w1.getByLabel('Reason for grounding').fill('Right brake soft (squawk)');
      await w1.getByRole('button', { name: 'Ground aircraft' }).click();
      await expect(w1.getByRole('status')).toContainText('N12345 is grounded');
      await w2.reload();
      await w2.getByLabel('Requirement').selectOption('FR_24');
      await expect(w2.locator('#outbox-table tr', { hasText: 'pat@aero.test' }).filter({ hasText: 'N12345' })).toHaveCount(1);

      // Pat can no longer book it (QR_01).
      await logout(w1);
      await login(w1, 'pat');
      await openScheduleTomorrow(w1);
      await expect(slot(w1, 'N12345', tomorrow, '15:00')).toHaveClass(/\bgrounded\b/);
      await expect(w1.locator('#schedule-grid th[data-tail="N12345"]')).toContainText('Grounded');

      // Demo tools -> +1 day: Taylor's 30-day reminder (FR_18).
      await w2.locator('footer').getByRole('link', { name: 'Demo tools' }).click();
      await w2.getByRole('button', { name: '+1 day' }).click();
      await expect(w2.getByRole('status')).toContainText('1 reminder');
      await w2.locator('footer').getByRole('link', { name: 'Outbox' }).click();
      await w2.getByLabel('Requirement').selectOption('FR_18');
      await expect(w2.locator('#outbox-table tr', { hasText: 'taylor@aero.test' })).toHaveCount(1);

      // +1 day twice more: N77001's annual has passed; grounded automatically and Pat notified (FR_20, FR_24).
      await w2.locator('footer').getByRole('link', { name: 'Demo tools' }).click();
      for (const n of [2, 3]) {
        await w2.getByRole('button', { name: '+1 day' }).click();
        await expect(w2.locator('#sim-now')).toHaveAttribute('data-date', dayFromToday(n));
      }
      await menu(w2, 'Fleet').click();
      await expect(w2.locator('#fleet-table tr[data-tail="N77001"] .badge')).toHaveText('Grounded');
      await w2.locator('footer').getByRole('link', { name: 'Outbox' }).click();
      await w2.getByLabel('Requirement').selectOption('FR_24');
      await expect(w2.locator('#outbox-table tr', { hasText: 'pat@aero.test' }).filter({ hasText: 'N77001' })).toHaveCount(1);
    });
  } finally {
    await ctx1.close();
    await ctx2.close();
    await resetDemo(baseURL); // leave the shared server at real time for the other tests
  }
});

// ---------------------------------------------------------------- step 5: saving data

function startServer(port, dbPath, uploadDir) {
  const proc = spawn(process.execPath, ['src/server.js'], {
    env: { ...process.env, PORT: String(port), NODE_ENV: 'test', AERO_DB_PATH: dbPath, AERO_UPLOAD_DIR: uploadDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start')), 20_000);
    proc.stdout.on('data', (d) => {
      if (String(d).includes('listening')) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.on('exit', (code) => reject(new Error(`server exited with ${code}`)));
  });
}
const stopServer = (proc) => new Promise((resolve) => {
  proc.removeAllListeners('exit');
  proc.on('exit', resolve);
  proc.kill('SIGINT'); // like Ctrl+C
});

test('DEMO_PLAN §3 step 5: bookings are still there after the server is stopped and started again', async ({ browser }) => {
  test.setTimeout(60_000);
  const dir = mkdtempSync(join(tmpdir(), 'aero-restart-'));
  const port = Number(process.env.E2E_PORT || 3100) + 1;
  const base = `http://127.0.0.1:${port}`;
  const tomorrow = dayFromToday(1);
  let server = await startServer(port, join(dir, 'aero.db'), join(dir, 'uploads'));
  const ctx = await browser.newContext({ baseURL: base, viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  try {
    await login(page, 'jordan');
    await openScheduleTomorrow(page);
    await slot(page, 'N12345', tomorrow, '17:00').click();
    await page.locator('#booking-panel').getByRole('button', { name: 'Confirm Booking' }).click();
    await expect(page.getByRole('status')).toContainText('Booking confirmed: N12345');

    await stopServer(server); // Ctrl+C
    server = await startServer(port, join(dir, 'aero.db'), join(dir, 'uploads')); // npm start again

    await page.goto('/bookings.html'); // refresh: still logged in (sessions are stored in SQLite, D-107)
    await expect(page.locator('#whoami')).toContainText('Jordan Pilot');
    await expect(page.locator('#bookings-table tr', { hasText: `${tomorrow} 17:00` }).filter({ hasText: 'N12345' })).toContainText('Confirmed');
  } finally {
    await ctx.close();
    await stopServer(server);
    rmSync(dir, { recursive: true, force: true });
  }
});
