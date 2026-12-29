import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { routes } from '../../app/routes';
import { KayaDB } from '../../db/db';
import { DbProvider } from '../../db/DbContext';
import { completeOnboarding } from '../../db/repos/onboarding';
import { finishSession, startSession } from '../../db/repos/training';
import { seedDatabase } from '../../db/seed';
import { localDate } from '../../domain/localDate';
import { fixedClock, resetClock, setClock } from '../../lib/clock';

let db: KayaDB;
beforeEach(async () => {
  setClock(fixedClock('2026-12-21T07:00', 'Asia/Kolkata')); // Mon, week 2 (split week)
  db = new KayaDB(`swap-${crypto.randomUUID()}`);
  await seedDatabase(db);
  await completeOnboarding(db, {
    today: localDate('2026-12-21'),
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
const MON = '/plan/day/2026-12-21';

describe('Do a different workout (swap days)', () => {
  it('Monday swaps with Tuesday; both show it; Undo puts both back', async () => {
    const u = userEvent.setup();
    const router = renderAt(MON);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Chest + Triceps' }),
    ).toBeInTheDocument();
    await u.click(screen.getByRole('link', { name: /Do a different workout/ }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Do a different workout' }),
    ).toBeInTheDocument();
    const options = screen.getAllByRole('button').map((b) => b.textContent ?? '');
    expect(options.some((o) => o.includes('Back + Biceps') && o.includes('Tue 22/12'))).toBe(true);
    expect(options.some((o) => o.includes('27/12'))).toBe(false); // Sunday rest
    await u.click(screen.getByRole('button', { name: 'Swap with Back + Biceps, Tue 22/12' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/plan/day/2026-12-21'));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Back + Biceps' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/swapped with Tue 22\/12 ·/)).toBeInTheDocument(); // day subtitle
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Move to Sunday' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument(); // toast
    await u.click(screen.getByRole('button', { name: 'Undo swap' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Chest + Triceps' }),
    ).toBeInTheDocument();
  });

  it('no swap while a workout is in progress', async () => {
    await startSession(db, { name: 'Chest + Triceps', programDayId: 'split_chest_tri' });
    renderAt(MON);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Chest + Triceps' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Do a different workout/ })).toBeNull();
  });

  it('a done workout offers no swap', async () => {
    const s = await startSession(db, { name: 'Chest + Triceps', programDayId: 'split_chest_tri' });
    await finishSession(db, s.id, { states: [] });
    renderAt(MON);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Chest + Triceps' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Do a different workout/ })).toBeNull();
  });

  it("Today's card links to the swap", async () => {
    const u = userEvent.setup();
    const router = renderAt('/');
    await u.click(await screen.findByRole('link', { name: /Do a different workout/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/plan/day/2026-12-21/swap'));
  });
});
