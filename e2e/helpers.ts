import { expect, type Page } from '@playwright/test';

/** Setup through the real screens: start Mon 14/12/2026, 175 cm, 80 kg, waist 92, neck 38. */
export async function onboard(page: Page, start = /Mon 14\/12\/2026/) {
  await page.goto('./');
  const got = page.getByRole('button', { name: 'Got it' });
  if (await got.isVisible().catch(() => false)) await got.click();
  await page.getByRole('heading', { name: 'Welcome to Kaya' }).waitFor();
  await page.getByRole('checkbox', { name: 'I understand' }).check();
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByRole('radio', { name: start }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Name').fill('Test');
  await page.getByLabel('Date of birth').fill('1996-06-01');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Height, cm').fill('175');
  await page.getByLabel('Weight, kg').fill('80');
  await page.getByLabel('Waist at belly button, cm').fill('92');
  await page.getByLabel('Neck, cm').fill('38');
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}
