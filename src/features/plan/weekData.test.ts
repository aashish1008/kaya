import { KayaDB } from '../../db/db';
import { completeOnboarding } from '../../db/repos/onboarding';
import { loadDayPlan, setSessionMinutes, startCustomDay } from '../../db/repos/plan';
import { seedDatabase } from '../../db/seed';
import { localDate } from '../../domain/localDate';
import { sessionSeconds } from '../../domain/sessionFit';
import { fixedClock, resetClock, setClock } from '../../lib/clock';
import { loadWorkout, startPlannedSession } from '../workout/sessionData';
import { fittedDayPlan, loadWeek } from './weekData';

let db: KayaDB;
const T = localDate('2026-12-22');
beforeEach(async () => {
  setClock(fixedClock('2026-12-22T07:00', 'Asia/Kolkata'));
  db = new KayaDB(`wd-${crypto.randomUUID()}`);
  await seedDatabase(db);
  await completeOnboarding(db, {
    today: T,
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

const secs = (p: { items: { pe: { sets: number; rest_sec: number } }[] } | undefined) =>
  sessionSeconds((p?.items ?? []).map((i) => i.pe));

describe('plans fitted to the workout length', () => {
  it('loadWeek applies the fit to suggested days and leaves a custom day alone', async () => {
    await setSessionMinutes(db, 45);
    await startCustomDay(db, 'fb_b');
    const seededB = await loadDayPlan(db, 'fb_b');
    const week = await loadWeek(db, 1, T);
    expect(week?.budgetMin).toBe(45);
    expect(secs(week?.plans.get('fb_a'))).toBeLessThanOrEqual(45 * 60);
    expect(week?.plans.get('fb_b')?.items.map((i) => i.pe.sets)).toEqual(
      seededB?.items.map((i) => i.pe.sets),
    );
  });

  it('a 90 min budget never grows beginner weeks 1–4 and never shrinks later weeks', async () => {
    await setSessionMinutes(db, 60);
    const w1at60 = secs((await loadWeek(db, 1, T))?.plans.get('fb_a'));
    const w5at60 = secs((await loadWeek(db, 5, T))?.plans.get('fb_a'));
    await setSessionMinutes(db, 90);
    expect(secs((await loadWeek(db, 1, T))?.plans.get('fb_a'))).toBe(w1at60);
    // The beginner seed is already near its volume limits, so growing is small or none,
    // but a longer budget never shrinks a day and never passes the set caps.
    const w5 = await loadWeek(db, 5, T);
    expect(secs(w5?.plans.get('fb_a'))).toBeGreaterThanOrEqual(w5at60);
    for (const p of w5?.plans.values() ?? [])
      for (const it of p.items) expect(it.pe.sets).toBeLessThanOrEqual(5);
  });

  it('fittedDayPlan gives the fitted day for a date', async () => {
    await setSessionMinutes(db, 45);
    const p = await fittedDayPlan(db, 'fb_a', localDate('2026-12-14'));
    expect(secs(p ?? undefined)).toBeLessThanOrEqual(45 * 60);
  });

  it('an in-progress workout keeps the sets it started with when the length changes', async () => {
    const plan = (await fittedDayPlan(db, 'split_back_bi', T))!;
    const session = await startPlannedSession(db, plan);
    const before = (await loadWorkout(db, session.id))?.items.map(
      (i) => i.sets.length + i.programExercise.sets,
    );
    await setSessionMinutes(db, 45);
    const after = (await loadWorkout(db, session.id))?.items.map(
      (i) => i.sets.length + i.programExercise.sets,
    );
    expect(after).toEqual(before);
  });
});
