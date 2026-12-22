import { localDate as d } from '../domain/localDate';
import {
  completeOnboarding,
  loadDraft,
  saveDraft,
  type OnboardingResult,
} from './repos/onboarding';
import { activeGoals, currentSchedule, getProfile, targetsOn } from './repos/profile';
import { measurements, weights } from './repos/body';
import { seedDatabase } from './seed';
import { setupTestDb } from './testing';

const getDb = setupTestDb();
const TODAY = d('2026-12-21');

const result = (over: Partial<OnboardingResult> = {}): OnboardingResult => ({
  today: TODAY,
  startDate: d('2026-12-14'),
  programId: 'beginner_alt',
  profile: {
    name: 'Me',
    birthDate: d('1996-06-01'),
    heightCm: 175,
    activityLevel: 2,
    dietType: 'egg',
    trainingDays: 6,
    equipment: ['machines', 'dumbbells'],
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
  goals: { targetWeightKg: 75, targetWaistCm: 86, strength: null },
  ...over,
});

describe('finish setup', () => {
  it('saves profile, targets, goals, first weigh-in, measurement and schedule together', async () => {
    const db = getDb();
    await seedDatabase(db);
    await saveDraft(db, { step: 7 });
    await completeOnboarding(db, result());

    expect(await getProfile(db)).toMatchObject({
      name: 'Me',
      level: 'beginner',
      level_started_on: '2026-12-14',
      equipment: ['machines', 'dumbbells'],
    });
    expect(await targetsOn(db, TODAY)).toMatchObject({
      kcal: 1970,
      protein_g: 160,
      reason: 'Starting estimate (onboarding)',
    });
    expect((await activeGoals(db)).map((g) => [g.kind, g.target_value, g.start_value])).toEqual(
      expect.arrayContaining([
        ['weight', 75, 80],
        ['waist', 86, 92],
      ]),
    );
    expect((await weights(db)).map((w) => w.weight_kg)).toEqual([80]);
    expect((await measurements(db))[0]).toMatchObject({ waist_navel_cm: 92, neck_cm: 38 });
    expect(await currentSchedule(db)).toMatchObject({
      program_id: 'beginner_alt',
      start_date: '2026-12-14',
    });
    expect(await loadDraft(db)).toBeUndefined();
  });

  it('saves nothing if anything is invalid', async () => {
    const db = getDb();
    await seedDatabase(db);
    await expect(
      completeOnboarding(db, result({ body: { weightKg: 80, waistCm: 92, neckCm: 999 } })),
    ).rejects.toThrow('neck_cm');
    expect(await getProfile(db)).toBeUndefined();
    expect(await db.targets.count()).toBe(0);
    expect(await db.weight_log.count()).toBe(0);
  });

  it('waits for the program data to be loaded', async () => {
    const db = getDb();
    await expect(completeOnboarding(db, result())).rejects.toThrow('not loaded yet');
    expect(await getProfile(db)).toBeUndefined();
  });

  it('keeps the draft between launches', async () => {
    const db = getDb();
    await saveDraft(db, { step: 3, name: 'Me' });
    expect(await loadDraft(db)).toEqual({ step: 3, name: 'Me' });
  });
});
