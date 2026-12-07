// FR_01, FR_02 and spec Table 1: login page and role-based menus (TEST_PLAN.md "Browser tests").
import { test, expect } from '@playwright/test';
import { ACCOUNTS, MENUS, PASSWORD, login, resetDemo } from './helpers.js';

test.beforeEach(async ({ baseURL }) => {
  await resetDemo(baseURL);
});

for (const key of ['pat', 'cfi', 'mechanic', 'admin']) {
  const acct = ACCOUNTS[key];
  test(`Table 1: ${acct.role} logs in and the menu is exactly ${MENUS[acct.role].join(', ')}`, async ({ page }) => {
    await login(page, key);
    await expect(page.locator('#menu a')).toHaveText(MENUS[acct.role]);
    await expect(page.locator('#whoami')).toContainText(`${acct.name} (${acct.role})`);
    // Every page shows the same top navigation (spec 3.1): open each menu item and check it again.
    for (const item of MENUS[acct.role]) {
      await page.locator('#menu').getByRole('link', { name: item, exact: true }).click();
      await expect(page.locator('#menu a')).toHaveText(MENUS[acct.role]);
      await expect(page.locator('#menu a[aria-current="page"]')).toHaveText(item);
      await expect(page.locator('h1')).toBeVisible();
    }
  });
}

test('FR_01: the login page lists the demo accounts and a click fills in the login form', async ({ page }) => {
  await page.goto('/');
  const list = page.locator('#demo-accounts');
  for (const acct of Object.values(ACCOUNTS)) {
    await expect(list).toContainText(acct.email);
    await expect(list).toContainText(acct.role);
  }
  await list.getByRole('button', { name: new RegExp(ACCOUNTS.riley.email) }).click();
  await expect(page.getByLabel('Email')).toHaveValue(ACCOUNTS.riley.email);
  await expect(page.getByLabel('Password')).toHaveValue(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.locator('#whoami')).toContainText('Riley Student');
});

test('FR_01: a wrong password shows what failed and what to do next, and stays on the login page', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email').fill(ACCOUNTS.pat.email);
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Log in' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Login failed');
  await expect(alert).toContainText(/try again/i);
  await expect(page.locator('#whoami')).toHaveCount(0);
});

test('FR_01: a page opened without logging in sends the user to the login page; Log out ends the session', async ({ page }) => {
  await page.goto('/fleet.html');
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
  await login(page, 'pat');
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
  await page.goto('/fleet.html');
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
});
