import { expect, test } from '@playwright/test';
import { onboard } from './helpers';

test('tabs, install guide and no external requests', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (req) => {
    if (!req.url().startsWith('http://localhost:4173/')) external.push(req.url());
  });

  await page.goto('./');
  await expect(page.getByRole('dialog', { name: 'Install Kaya on your iPhone' })).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();
  // The tabs need a finished setup.
  await onboard(page);

  const nav = page.getByRole('navigation', { name: 'Main' });
  for (const [tab, header] of [
    ['Plan', 'Your plan'],
    ['Food', 'Food'],
    ['Progress', 'Progress'],
    ['Me', 'Goals'],
    ['Today', 'Today'],
  ] as const) {
    await nav.getByRole('link', { name: tab }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(header);
  }

  await page.goto('./');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(external).toEqual([]);
});

test('serves the manifest with the iOS settings', async ({ request }) => {
  const res = await request.get('manifest.webmanifest');
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest).toMatchObject({
    name: 'Kaya',
    display: 'standalone',
    start_url: './',
    scope: './',
    theme_color: '#0E0F11',
    background_color: '#0E0F11',
  });
});
