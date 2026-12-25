import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { routes } from '../../app/routes';
import { KayaDB } from '../../db/db';
import { DbProvider } from '../../db/DbContext';
import { completeOnboarding } from '../../db/repos/onboarding';
import { startSession } from '../../db/repos/training';
import { seedDatabase } from '../../db/seed';
import { localDate } from '../../domain/localDate';
import { fixedClock, resetClock, setClock } from '../../lib/clock';
import { usableWith } from './equipmentFit';

let db: KayaDB;
beforeEach(async () => {
  setClock(fixedClock('2026-12-22T07:00', 'Asia/Kolkata')); // Tue, week 2
  db = new KayaDB(`edit-${crypto.randomUUID()}`);
  await seedDatabase(db);
  await completeOnboarding(db, {
    today: localDate('2026-12-22'),
    startDate: localDate('2026-12-14'),
    programId: 'beginner_alt',
    profile: {
      name: 'Me',
      birthDate: localDate('1996-06-01'),
      heightCm: 175,
      activityLevel: 2,
      dietType: 'egg',
      trainingDays: 6,
      equipment: ['machines', 'dumbbells', 'cables'],
      dbIncrementKg: 2.5,
      bbUpperIncrementKg: 2.5,
      bbLowerIncrementKg: 5,
      machineIncrementKg: 5,
    },
    body: { weightKg: 80, waistCm: 92, neckCm: 38 },
    targets: {
      kcal: 1970,
      proteinG: 160,
      carbsG: 210,
      fatG: 55,
      fibreG: 30,
      steps: 8000,
      tdee: 2405,
    },
    goals: { targetWeightKg: null, targetWaistCm: null, strength: null },
  });
});
afterEach(async () => {
  resetClock();
  await db.delete();
});

const renderAt = (path: string) => {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <DbProvider db={db}>
      <RouterProvider router={router} />
    </DbProvider>,
  );
  return router;
};

// Mon 14/12/2026 is Full Body A (week 1, full-body week; A runs Mon and Fri).
const FB_A = '/plan/day/2026-12-14';
const row = (name: string) => screen.getByRole('group', { name });

describe('Edit day', () => {
  it('shows a tick box and Move buttons per exercise, and Add exercise and Done', async () => {
    const u = userEvent.setup();
    renderAt(FB_A);
    await u.click(await screen.findByRole('button', { name: 'Edit day' }));
    expect(row('Machine chest press')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Select Machine chest press' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Move Machine chest press up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Machine chest press down' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add exercise' })).toBeInTheDocument();
  });

  it('removing machine chest press asks with the chest warning and removes on confirm', async () => {
    const u = userEvent.setup();
    renderAt(FB_A);
    await u.click(await screen.findByRole('button', { name: 'Edit day' }));
    await u.click(screen.getByRole('checkbox', { name: 'Select Machine chest press' }));
    await u.click(screen.getByRole('button', { name: 'Remove 1' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(/Chest: down to 5 sets this week \(aim 6\u2060–\u206010\)\./);
    // The pec-deck on the same day also works the front delts, so they stay above their minimum.
    expect(dialog).not.toHaveTextContent(/Front delts/);
    expect(dialog).toHaveTextContent(/Remove anyway\?/);
    await u.click(within(dialog).getByRole('button', { name: 'Remove anyway' }));
    await waitFor(() =>
      expect(screen.queryByRole('group', { name: 'Machine chest press' })).toBeNull(),
    );
    expect(screen.getByText('Your version')).toBeInTheDocument();
  });

  it('moves an exercise down', async () => {
    const u = userEvent.setup();
    renderAt(FB_A);
    await u.click(await screen.findByRole('button', { name: 'Edit day' }));
    await u.click(screen.getByRole('button', { name: 'Move Machine chest press down' }));
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('group')
          .map((g) => g.getAttribute('aria-label'))
          .slice(0, 2),
      ).toEqual(['Lat pulldown', 'Machine chest press']),
    );
  });

  it('removes several exercises in one go', async () => {
    const u = userEvent.setup();
    renderAt(FB_A);
    await u.click(await screen.findByRole('button', { name: 'Edit day' }));
    const before = screen.getAllByRole('group').length;
    await u.click(screen.getByRole('checkbox', { name: 'Select Lat pulldown' }));
    await u.click(screen.getByRole('checkbox', { name: 'Select Leg press' }));
    await u.click(screen.getByRole('button', { name: 'Remove 2' }));
    const dialog = screen.queryByRole('dialog');
    if (dialog) await u.click(within(dialog).getByRole('button', { name: 'Remove anyway' }));
    await waitFor(() => expect(screen.getAllByRole('group')).toHaveLength(before - 2));
    expect(screen.queryByRole('group', { name: 'Lat pulldown' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Leg press' })).toBeNull();
  });

  it('Cancel clears the ticks; every exercise ticked cannot be removed', async () => {
    const u = userEvent.setup();
    renderAt('/plan/day/2026-12-15'); // Tue: Cardio + core (dead bug, side plank)
    await u.click(await screen.findByRole('button', { name: 'Edit day' }));
    await u.click(screen.getByRole('checkbox', { name: 'Select Dead bug' }));
    await u.click(screen.getByRole('checkbox', { name: 'Select Side plank' }));
    expect(screen.getByRole('button', { name: 'Remove 2' })).toBeDisabled();
    expect(screen.getByText('Keep at least one exercise.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('checkbox', { name: 'Select Dead bug' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Add exercise' })).toBeInTheDocument();
  });

  it('Reset to suggested restores the list', async () => {
    const u = userEvent.setup();
    renderAt(FB_A);
    await u.click(await screen.findByRole('button', { name: 'Edit day' }));
    await u.click(screen.getByRole('checkbox', { name: 'Select Plank' }));
    await u.click(screen.getByRole('button', { name: 'Remove 1' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Plank' })).toBeNull());
    await u.click(screen.getByRole('button', { name: 'Reset to suggested' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Go back to the suggested exercises for this day?');
    await u.click(within(dialog).getByRole('button', { name: 'Reset' }));
    expect(await screen.findByRole('group', { name: 'Plank' })).toBeInTheDocument();
    expect(screen.queryByText('Your version')).toBeNull();
  });

  it("Edit day is disabled while today's workout for this day is in progress", async () => {
    await startSession(db, { name: 'Back + Biceps', programDayId: 'split_back_bi' });
    renderAt('/plan/day/2026-12-22');
    expect(await screen.findByRole('button', { name: 'Edit day' })).toBeDisabled();
    expect(screen.getByText(/Finish the .* workout in progress first\./)).toBeInTheDocument();
  });

  it('editing is locked on every date of a day whose workout is in progress', async () => {
    // A Full Body A workout is open (today); Mon 14/12 is also Full Body A.
    await startSession(db, { name: 'Full Body A', programDayId: 'fb_a' });
    renderAt(`${FB_A}?edit=1`);
    expect(
      await screen.findByText(/Finish the .* workout in progress first\./),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit day' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull();
  });

  it('the add screen is locked while that day is in progress', async () => {
    await startSession(db, { name: 'Full Body A', programDayId: 'fb_a' });
    renderAt(`${FB_A}/add`);
    expect(
      await screen.findByText(/Finish the .* workout in progress first\./),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Add / })).toBeNull();
  });
});

describe('Add exercise', () => {
  it('lists Suggested first and hides exercises already in the day and ones needing missing equipment', async () => {
    const u = userEvent.setup();
    renderAt(FB_A);
    await u.click(await screen.findByRole('button', { name: 'Edit day' }));
    await u.click(screen.getByRole('button', { name: 'Add exercise' }));
    const headings = (await screen.findAllByRole('heading', { level: 2 })).map(
      (h) => h.textContent,
    );
    expect(headings[0]).toBe('Suggested');
    expect(screen.queryByRole('button', { name: 'Add Machine chest press' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Barbell bench press' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Pull-up/ })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Cable fly' }).length).toBeGreaterThan(0);
  });

  it('adds several exercises at once and returns to the day with them last', async () => {
    const u = userEvent.setup();
    const router = renderAt(FB_A);
    await u.click(await screen.findByRole('button', { name: 'Edit day' }));
    await u.click(screen.getByRole('button', { name: 'Add exercise' }));
    expect(await screen.findByRole('button', { name: 'Add exercises' })).toBeDisabled();
    const fly = (await screen.findAllByRole('button', { name: 'Cable fly' }))[0]!;
    await u.click(fly);
    expect(fly).toHaveAttribute('aria-pressed', 'true');
    await u.click(screen.getAllByRole('button', { name: 'Hammer curl' })[0]!);
    await u.click(screen.getByRole('button', { name: 'Add 2 exercises' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/plan/day/2026-12-14'));
    expect(router.state.location.search).toBe('?edit=1');
    const rows = await screen.findAllByRole('group');
    expect(rows.slice(-2).map((r) => r.getAttribute('aria-label'))).toEqual([
      'Cable fly',
      'Hammer curl',
    ]);
    expect(screen.getByText('Your version')).toBeInTheDocument();
  });
});

describe('usableWith', () => {
  const ex = (id: string, equipment: string) => ({ id, equipment }) as never;
  it('maps exercise equipment to what the user has', () => {
    const owned = ['machines', 'dumbbells', 'cables'] as const;
    expect(usableWith(ex('cable_fly', 'cable'), [...owned])).toBe(true);
    expect(usableWith(ex('bb_bench_press', 'barbell'), [...owned])).toBe(false);
    expect(usableWith(ex('pushup', 'bodyweight'), [...owned])).toBe(true);
    expect(usableWith(ex('pullup', 'bodyweight'), [...owned])).toBe(false);
    expect(usableWith(ex('pullup', 'bodyweight'), ['pullup_bar'])).toBe(true);
  });
});
