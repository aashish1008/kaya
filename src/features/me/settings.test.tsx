import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/routes';
import { DbProvider } from '../../db/DbContext';
import { KayaDB } from '../../db/db';
import { logDiagnostic, setMeta } from '../../db/repos/meta';
import { diagnosticsFile } from '../../db/backup/diagnostics';
import { getProfile } from '../../db/repos/profile';
import { onboardTestUser } from '../../db/testing';
import { fixedClock, nowMs, resetClock, setClock } from '../../lib/clock';

let db: KayaDB;
const at = (iso: string) => setClock(fixedClock(iso, 'Asia/Kolkata'));

beforeEach(async () => {
  at('2026-12-14T07:00');
  db = new KayaDB(`settings-${crypto.randomUUID()}`);
  await onboardTestUser(db);
  at('2026-12-22T07:10');
});
afterEach(async () => {
  resetClock();
  await db.delete();
});

const renderSettings = () => {
  const router = createMemoryRouter(routes, { initialEntries: ['/me/settings'] });
  render(
    <DbProvider db={db}>
      <RouterProvider router={router} />
    </DbProvider>,
  );
  return router;
};
const row = (title: string) =>
  screen.getByText(title, { selector: '.list-row__title' }).closest('.list-row') as HTMLElement;

describe('Settings', () => {
  it('shows the program as set up, read-only', async () => {
    renderSettings();
    await screen.findByRole('heading', { level: 1, name: 'Settings' });
    expect(within(row('Program start')).getByText('Mon 14/12/2026')).toBeInTheDocument();
    expect(within(row('Training days')).getByText('Mon–Sat')).toBeInTheDocument();
    expect(within(row('Week pattern')).getByText('Alternating')).toBeInTheDocument();
  });

  it('changes the check-in day, dumbbell jump and diet type', async () => {
    const u = userEvent.setup();
    renderSettings();
    const day = await screen.findByRole('radiogroup', { name: 'Check-in day' });
    await u.click(within(day).getByRole('radio', { name: 'Sat' }));
    const jump = screen.getByRole('radiogroup', { name: 'Dumbbell jump' });
    await u.click(within(jump).getByRole('radio', { name: '2 kg' }));
    const diet = screen.getByRole('radiogroup', { name: 'Diet type' });
    await u.click(within(diet).getByRole('radio', { name: 'Vegetarian' }));
    await vi.waitFor(async () =>
      expect(await getProfile(db)).toMatchObject({
        checkin_weekday: 6,
        db_increment_kg: 2,
        diet_type: 'veg',
      }),
    );
  });

  it('explains reminders are set in the Clock or Reminders app', async () => {
    renderSettings();
    expect(await screen.findByText(/Clock or Reminders app/)).toBeInTheDocument();
    // Set up before v1.2.0: no training time yet.
    expect(within(row('Workout')).getByText('Set your training time below')).toBeInTheDocument();
  });

  it('sets the training time, and the workout reminder follows it', async () => {
    const u = userEvent.setup();
    renderSettings();
    const when = await screen.findByRole('radiogroup', { name: 'When do you usually train?' });
    await u.click(within(when).getByRole('radio', { name: 'Evening' }));
    // Saved first, then the screen updates from the database.
    await vi.waitFor(() => expect(screen.getByLabelText('Usual start time')).toHaveValue('19:00'));
    await u.clear(screen.getByLabelText('Usual start time'));
    await u.type(screen.getByLabelText('Usual start time'), '18:30');
    await vi.waitFor(async () => expect((await getProfile(db))?.training_time).toBe('18:30'));
    expect(await within(row('Workout')).findByText('18:30 on training days')).toBeInTheDocument();
  });

  it('shows the last backup, amber after 8 days', async () => {
    renderSettings();
    expect(await screen.findByText('Never backed up')).toHaveClass('tone-warn');
  });

  it('a recent backup is not amber', async () => {
    await setMeta(db, 'last_backup_at', nowMs() - 2 * 86_400_000);
    renderSettings();
    expect(await screen.findByText('Last backup: 2 days ago')).not.toHaveClass('tone-warn');
  });

  it('shows the version and the disclaimer', async () => {
    renderSettings();
    expect(await screen.findByText(/^Kaya \d+\.\d+\.\d+$/)).toBeInTheDocument();
    expect(screen.getByText(/not medical advice/)).toBeInTheDocument();
  });

  it('says how many errors are logged and offers Send diagnostics', async () => {
    await logDiagnostic(db, new Error('boom'), { area: 'Food' });
    renderSettings();
    expect(await screen.findByText('1 error logged on this phone')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send diagnostics' })).toBeInTheDocument();
  });

  it('the diagnostics file holds the errors and the app version, nothing else', async () => {
    await logDiagnostic(db, new Error('boom'), { area: 'Food' });
    const file = await diagnosticsFile(db);
    expect(file.name).toBe('kaya-diagnostics-2026-12-22.json');
    const body = JSON.parse(await file.text()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual([
      'app',
      'entries',
      'exported_at',
      'user_agent',
      'version',
    ]);
    expect((body.entries as { message: string }[])[0]?.message).toBe('boom');
  });
});
