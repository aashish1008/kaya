import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/routes';
import { DbProvider } from '../../db/DbContext';
import { KayaDB } from '../../db/db';
import { completeOnboarding } from '../../db/repos/onboarding';
import { seedDatabase, seedFoodId } from '../../db/seed';
import { localDate } from '../../domain/localDate';
import { fixedClock, resetClock, setClock } from '../../lib/clock';
import { usePlateStore } from '../../stores/plateStore';

/** Test-only: a seeded, onboarded database and a router at a path (Mon 21/12/2026, 13:00). */
export function setupFoodScreens() {
  let db: KayaDB;
  beforeEach(async () => {
    setClock(fixedClock('2026-12-21T13:00', 'Asia/Kolkata')); // midday → Lunch by default
    usePlateStore.getState().clear();
    db = new KayaDB(`food-${crypto.randomUUID()}`);
    await seedDatabase(db);
    await completeOnboarding(db, {
      today: localDate('2026-12-14'),
      startDate: localDate('2026-12-14'),
      programId: 'beginner_alt',
      profile: {
        name: 'Me',
        birthDate: localDate('1996-06-01'),
        heightCm: 175,
        activityLevel: 2,
        dietType: 'veg',
        trainingDays: 6,
        equipment: ['machines', 'dumbbells', 'cables'],
        dbIncrementKg: 2.5,
        bbUpperIncrementKg: 2.5,
        bbLowerIncrementKg: 5,
        machineIncrementKg: 5,
      },
      body: { weightKg: 80, waistCm: 92, neckCm: 38 },
      targets: {
        kcal: 2000,
        proteinG: 150,
        carbsG: 190,
        fatG: 60,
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
  return {
    db: () => db,
    foodId: (name: string) => seedFoodId(name),
    renderAt: (
      path: string | (string | { pathname: string; search?: string; state?: unknown })[],
    ) => {
      const router = createMemoryRouter(routes, {
        initialEntries: Array.isArray(path) ? path : [path],
      });
      render(
        <DbProvider db={db}>
          <RouterProvider router={router} />
        </DbProvider>,
      );
      return router;
    },
  };
}
