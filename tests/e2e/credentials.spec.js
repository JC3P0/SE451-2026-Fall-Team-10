// FR_13, FR_14, FR_15 on the My Credentials page (Figure 3): uploads, Pending status, expiration dates.
import { test, expect } from '@playwright/test';
import { dayFromToday, login, resetDemo } from './helpers.js';

test.beforeEach(async ({ baseURL }) => {
  await resetDemo(baseURL);
});

const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000' +
  '1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

test('FR_13 / FR_14: a pilot uploads an endorsement; it shows Pending CFI review and does not count yet', async ({ page }) => {
  await login(page, 'jordan');
  await page.locator('#menu').getByRole('link', { name: 'My Credentials' }).click();
  await expect(page.locator('#credentials-table tr[data-item="complex"] .badge')).toHaveText('Not on file');
  await page.getByLabel('Document type').selectOption({ label: 'Complex endorsement' });
  await expect(page.getByLabel('Expiration date (required)')).toBeHidden();
  await page.getByLabel(/^File/).setInputFiles({ name: 'complex.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Submit for CFI Review' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await expect(page.locator('#credentials-table tr[data-item="complex"] .badge')).toHaveText('Pending CFI review');
  await expect(page.locator('#uploads')).toContainText('complex.png');
});

test('FR_15: uploading a medical with an expiration date (date picker) updates the expiration shown', async ({ page }) => {
  await login(page, 'sam'); // medical expired
  await page.locator('#menu').getByRole('link', { name: 'My Credentials' }).click();
  await expect(page.locator('#credentials-table tr[data-item="medical"] .badge')).toHaveText('Expired');
  await page.getByLabel('Document type').selectOption({ label: 'Medical certificate' });
  await page.getByLabel(/^File/).setInputFiles({ name: 'medical.png', mimeType: 'image/png', buffer: PNG });
  // Without the expiration date: refused with why and what next.
  await page.getByRole('button', { name: 'Upload' }).click();
  await expect(page.getByRole('alert')).toContainText(/expiration date/i);
  await expect(page.getByRole('alert')).toContainText('What you can do next');

  const expires = dayFromToday(365);
  await page.getByLabel('Expiration date (required)').fill(expires);
  await page.getByRole('button', { name: 'Upload' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await expect(page.locator('#credentials-table tr[data-item="medical"]')).toContainText(expires);
  await expect(page.locator('#credentials-table tr[data-item="medical"] .badge')).toHaveText('Current');
});

test('FR_13: a file over 10 MB or of the wrong type is refused with the reason and what to do next', async ({ page }) => {
  await login(page, 'pat');
  await page.locator('#menu').getByRole('link', { name: 'My Credentials' }).click();
  await page.getByLabel('Document type').selectOption({ label: 'Tailwheel endorsement' });
  await page.getByLabel(/^File/).setInputFiles({ name: 'huge.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
  await page.getByRole('button', { name: 'Submit for CFI Review' }).click();
  await expect(page.getByRole('alert')).toContainText('10 MB');
  await expect(page.getByRole('alert')).toContainText('What you can do next');

  await page.getByLabel(/^File/).setInputFiles({ name: 'notes.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('x') });
  await page.getByRole('button', { name: 'Submit for CFI Review' }).click();
  await expect(page.getByRole('alert')).toContainText(/PDF, JPG or PNG/);
  await expect(page.locator('#credentials-table tr[data-item="tailwheel"] .badge')).toHaveText('Not on file');
});
