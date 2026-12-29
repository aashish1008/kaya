import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { routes } from '../../app/routes';
import { KayaDB } from '../../db/db';
import { DbProvider } from '../../db/DbContext';
import { completeOnboarding } from '../../db/repos/onboarding';
import { seedDatabase } from '../../db/seed';
import { localDate } from '../../domain/localDate';
import { fixedClock, resetClock, setClock } from '../../lib/clock';

let db: KayaDB;
beforeEach(async () => {
  setClock(fixedClock('2026-12-22T07:00', 'Asia/Kolkata')); // Tue, week 2
  db = new KayaDB(`preview-${crypto.randomUUID()}`);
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

const FB_A = '/plan/day/2026-12-14';

describe('Preview an exercise before picking it', () => {
  it('Add exercise: Preview shows how it is done; Pick this exercise picks it; picks stay', async () => {
    const u = userEvent.setup();
    renderAt(FB_A);
    await u.click(await screen.findByRole('button', { name: 'Edit day' }));
    await u.click(screen.getByRole('button', { name: 'Add exercise' }));
    // A pick made before previewing.
    await u.click((await screen.findAllByRole('button', { name: 'Hammer curl' }))[0]!);
    await u.click(screen.getAllByRole('button', { name: 'Preview Cable fly' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Cable fly' });
    expect(within(dialog).getByText('How to')).toBeInTheDocument();
    expect(within(dialog).getByText('Cable')).toBeInTheDocument(); // equipment tag
    await u.click(within(dialog).getByRole('button', { name: 'Pick this exercise' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Cable fly' })[0]).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getAllByRole('button', { name: 'Hammer curl' })[0]).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Add 2 exercises' })).toBeEnabled();
    // Reopening a picked exercise offers to remove it; Close changes nothing.
    await u.click(screen.getAllByRole('button', { name: 'Preview Cable fly' })[0]!);
    const again = await screen.findByRole('dialog', { name: 'Cable fly' });
    expect(within(again).getByRole('button', { name: 'Remove from picks' })).toBeInTheDocument();
    await u.click(within(again).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add 2 exercises' })).toBeEnabled();
  });

  it('Replace: Preview, then Choose this one selects it', async () => {
    const u = userEvent.setup();
    renderAt('/exercise/machine_chest_press/replace?pe=fb_a:0');
    const preview = (await screen.findAllByRole('button', { name: /^Preview / }))[0]!;
    const name = (preview.getAttribute('aria-label') ?? '').replace(/^Preview /, '');
    await u.click(preview);
    const dialog = await screen.findByRole('dialog', { name });
    await u.click(within(dialog).getByRole('button', { name: 'Pick this exercise' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    const radio = screen.getAllByRole('radio').find((r) => r.textContent?.startsWith(name));
    expect(radio).toHaveAttribute('aria-checked', 'true');
  });

  it('an assisted machine says that more weight means more help', async () => {
    const u = userEvent.setup();
    renderAt(FB_A);
    await u.click(await screen.findByRole('button', { name: 'Edit day' }));
    await u.click(screen.getByRole('button', { name: 'Add exercise' }));
    await u.click((await screen.findAllByRole('button', { name: 'Preview Assisted dip' }))[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Assisted dip' });
    expect(within(dialog).getByText('More weight = more help')).toBeInTheDocument();
  });
});
