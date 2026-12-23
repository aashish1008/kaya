import { afterEach, beforeEach } from 'vitest';
import { fixedClock, resetClock, setClock } from '../lib/clock';
import { KayaDB, type SchemaVersion } from './db';

/** Test-only: a fresh in-memory database per test, with the clock fixed at Mon 21/12/2026 07:00 IST. */
export function setupTestDb(versions?: readonly SchemaVersion[]): () => KayaDB {
  let db: KayaDB;
  beforeEach(async () => {
    setClock(fixedClock('2026-12-21T07:00', 'Asia/Kolkata'));
    db = new KayaDB(`test-${crypto.randomUUID()}`, versions);
    await db.open();
  });
  afterEach(async () => {
    resetClock();
    await db.delete();
  });
  return () => db;
}

/**
 * Test-only: a seeded database with setup finished — program start Mon 14/12/2026, 80 kg,
 * waist 92 cm, targets 2,000 kcal (maintenance 2,405), goals 74 kg and waist 87 cm.
 */
export async function onboardTestUser(db: KayaDB): Promise<void> {
  const { seedDatabase } = await import('./seed');
  const { completeOnboarding } = await import('./repos/onboarding');
  const { localDate } = await import('../domain/localDate');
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
      dietType: 'nonveg',
      trainingDays: 6,
      equipment: ['machines', 'dumbbells', 'cables', 'barbell'],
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
    goals: { targetWeightKg: 74, targetWaistCm: 87, strength: null },
  });
}
