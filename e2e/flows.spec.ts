/// <reference lib="dom" />
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { onboard } from './helpers';

// RELIABILITY.md §6 flows, adapted to the web edition (PWA_EDITION.md): reload = app killed.
// Real calendar: the clock is fixed per test, in the user's zone.
test.use({ timezoneId: 'Asia/Kolkata', locale: 'en-GB' });

const at = (page: Page, iso: string) => page.clock.setFixedTime(new Date(`${iso}+05:30`));

test.beforeEach(async ({ page }) => {
  // No share sheet in desktop WebKit: Back up falls back to downloads, as it does on old iOS.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  });
});

test('start Chest + Triceps, log sets, reload, resume, finish, summary', async ({ page }) => {
  await at(page, '2026-12-21T07:00:00');
  await onboard(page);
  await expect(page.getByText('Mon 21/12/2026 · Week 2 · Split')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Chest + Triceps' })).toBeVisible();
  await page.getByRole('button', { name: 'Start workout' }).click();
  await expect(page).toHaveURL(/\/workout$/);

  // First time on this exercise: find the starting weight, then log every set of it
  // (2–3 sets, as fitted to the workout length).
  const lightest = page.getByRole('textbox', { name: /^Lightest/ });
  await lightest.fill('10');
  await lightest.blur();
  await page.getByRole('button', { name: /^Use .* as my working weight$/ }).click();
  await page.getByRole('button', { name: 'Set 1 done' }).waitFor();
  const sets = await page.getByRole('button', { name: /^Set \d+ done$/ }).count();
  expect(sets).toBeGreaterThanOrEqual(2);
  for (let n = 1; n <= sets; n++) {
    const done = page.getByRole('button', { name: `Set ${n} done` });
    await done.click();
    // After the last set the workout moves on to the next exercise.
    if (n < sets) await expect(done).toHaveAttribute('aria-pressed', 'true');
  }
  // Write-through: every tapped set is in IndexedDB before the app is "killed".
  await page.waitForFunction(
    (want) =>
      new Promise<boolean>((resolve) => {
        const req = indexedDB.open('kaya');
        req.onsuccess = () => {
          const all = req.result.transaction('set_log').objectStore('set_log').getAll();
          all.onsuccess = () => {
            const rows = all.result as { completed: number; is_warmup: number }[];
            resolve(rows.filter((r) => r.completed === 1 && r.is_warmup === 0).length === want);
            req.result.close();
          };
        };
      }),
    sets,
  );

  // The app is "killed" (page reload): every set was written on its tap.
  await page.goto('./');
  await expect(page.getByText(`${sets} sets logged so far.`)).toBeVisible();
  await page.getByRole('link', { name: 'Resume workout' }).click();
  await expect(page).toHaveURL(/\/workout$/);
  await page.getByRole('button', { name: /^Finish$/ }).click();
  await expect(page.getByRole('heading', { name: 'Workout complete' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Exercises' })).toContainText(`${sets}`);
});

test('add food, then Undo removes it', async ({ page }) => {
  await at(page, '2026-12-21T13:00:00');
  await onboard(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Food' }).click();
  await page.getByRole('link', { name: 'Add food' }).click();
  await page.getByRole('searchbox', { name: 'Search foods' }).fill('paneer');
  await page.getByRole('button', { name: /^Paneer, full-fat/ }).click();
  await page.getByRole('button', { name: /^Add to (Breakfast|Lunch|Snack|Dinner)$/ }).click();
  await expect(page.getByText(/^Added to .* · \+305 kcal$/)).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('Paneer, full-fat')).toHaveCount(0);
});

test('a weigh-in more than 3 % off the trend asks first', async ({ page }) => {
  // Set up the day before: the outlier question needs an earlier weigh-in to compare with.
  await at(page, '2026-12-20T07:00:00');
  await onboard(page, /Mon 21\/12\/2026/);
  await at(page, '2026-12-21T07:00:00');
  await page.goto('./');
  await page.getByRole('button', { name: 'Weigh in' }).click();
  const dialog = page.getByRole('dialog', { name: 'Morning weigh-in' });
  await dialog.getByRole('textbox', { name: 'Weight, kg' }).fill('86');
  await dialog.getByRole('button', { name: 'Save weight' }).click();
  await expect(dialog.getByText(/Is 86\.0 kg right\?/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Yes, save' }).click();
  await expect(page.getByText('Saved 86.0 kg')).toBeVisible();
});

test('on check-in Sunday the weekly check-in appears', async ({ page }) => {
  await at(page, '2026-12-21T07:00:00');
  await onboard(page);
  await expect(page.getByRole('link', { name: /Weekly check-in/ })).toHaveCount(0);
  await at(page, '2026-12-27T08:00:00');
  await page.goto('./');
  await page.getByRole('link', { name: /Weekly check-in/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Weekly check-in' })).toBeVisible();
  await expect(page.getByText('Sun 27/12/2026 · weeks 1–2')).toBeVisible();
});

/** Settings → Back up now; returns the JSON backup's parsed contents. */
async function backup(page: Page): Promise<{ tables: Record<string, unknown[]> }> {
  await page.goto('./me/settings');
  const download = page.waitForEvent('download', (d) =>
    /^kaya-\d{4}-\d\d-\d\d\.json$/.test(d.suggestedFilename()),
  );
  await page.getByRole('button', { name: 'Back up now' }).click();
  const path = await (await download).path();
  return JSON.parse(await readFile(path, 'utf8')) as { tables: Record<string, unknown[]> };
}

test('export → change something → import gives back exactly the original', async ({ page }) => {
  await at(page, '2026-12-21T07:00:00');
  await onboard(page);
  const before = await backup(page);
  const file = JSON.stringify(before);

  // A weigh-in after the backup…
  await page.goto('./');
  await page.getByRole('button', { name: 'Weigh in' }).click();
  await page.getByRole('textbox', { name: 'Weight, kg' }).fill('79.5');
  await page.getByRole('button', { name: 'Save weight' }).click();
  await expect(page.getByText('Saved 79.5 kg')).toBeVisible();

  // …is gone after restoring, and everything else matches the backup.
  await page.goto('./me/settings');
  await page.getByLabel('Import data').setInputFiles({
    name: 'kaya-2026-12-21.json',
    mimeType: 'application/json',
    buffer: Buffer.from(file),
  });
  await page.getByRole('button', { name: 'Replace everything' }).click();
  await expect(page.getByText('Backup restored.')).toBeVisible();
  const after = await backup(page);
  // last_backup_at changes with every backup; everything else must be identical.
  const withoutBackupTime = (t: Record<string, unknown[]>) => ({
    ...t,
    meta: (t.meta ?? []).filter((m) => (m as { key: string }).key !== 'last_backup_at'),
  });
  expect(withoutBackupTime(after.tables)).toEqual(withoutBackupTime(before.tables));
});
