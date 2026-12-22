import { localDate as d } from '../../domain/localDate';
import {
  emptyDraft,
  estimate,
  startDateOptions,
  startWeekHint,
  stepErrors,
  toResult,
  type Draft,
} from './model';

const TODAY = d('2026-12-21'); // a Monday

const complete = (): Draft => ({
  ...emptyDraft(TODAY),
  disclaimerAccepted: true,
  startDate: d('2026-12-14'),
  name: 'Me',
  birthDate: d('1996-06-01'), // 30 on 21/12/2026
  heightCm: 175,
  weightKg: 80,
  waistCm: 92,
  neckCm: 38,
});

describe('onboarding defaults', () => {
  it('program start defaults to today on a Monday, else the coming Monday', () => {
    expect(emptyDraft(TODAY).startDate).toBe('2026-12-21');
    expect(emptyDraft(d('2026-12-23')).startDate).toBe('2026-12-28');
  });

  it('offers Mondays from 4 weeks back to 2 weeks ahead', () => {
    const opts = startDateOptions(TODAY);
    expect(opts[0]).toBe('2026-11-23');
    expect(opts).toContain('2026-12-14');
    expect(opts.at(-1)).toBe('2027-01-04');
    expect(startWeekHint(d('2026-12-14'), TODAY)).toBe('Already in week 2');
    expect(startWeekHint(TODAY, TODAY)).toBe('Starts today, week 1');
    expect(startWeekHint(d('2026-12-28'), TODAY)).toBe('Starts in 7 days');
  });

  it('defaults: 6 training days, activity level 2, protein 2.0 g/kg', () => {
    expect(emptyDraft(TODAY)).toMatchObject({
      trainingDays: 6,
      activityLevel: 2,
      proteinGPerKg: 2,
    });
  });
});

describe('step checks', () => {
  it('blocks each step until it is valid', () => {
    const empty = emptyDraft(TODAY);
    expect(stepErrors('welcome', empty, TODAY)).toHaveLength(1);
    expect(stepErrors('start', { ...empty, startDate: d('2026-12-22') }, TODAY)).toEqual([
      'Pick a Monday',
    ]);
    expect(stepErrors('about', empty, TODAY)).toEqual([
      'Enter your name',
      'Enter your date of birth',
    ]);
    expect(stepErrors('about', { ...complete(), birthDate: d('2015-01-01') }, TODAY)).toEqual([
      'Kaya is built for adults aged 18–90',
    ]);
    expect(stepErrors('body', { ...complete(), weightKg: 300 }, TODAY)).toEqual([
      'Weight must be 30–250 kg',
    ]);
    expect(stepErrors('body', { ...complete(), neckCm: 60, waistCm: 55 }, TODAY)).toEqual([
      'Waist must be larger than neck',
    ]);
    expect(stepErrors('equipment', { ...complete(), equipment: [] }, TODAY)).toEqual([
      'Pick at least one',
    ]);
    expect(stepErrors('goals', { ...complete(), targetWeightKg: 50 }, TODAY)).toEqual([
      'Target weight should be at least 57 kg (a healthy BMI for your height)',
    ]);
    expect(
      stepErrors(
        'goals',
        { ...complete(), strength: { exerciseId: 'x', kg: null, reps: 5 } },
        TODAY,
      ),
    ).toEqual(['Strength goal needs an exercise, kg and reps']);
    for (const step of [
      'welcome',
      'start',
      'about',
      'body',
      'activity',
      'equipment',
      'goals',
      'summary',
    ] as const) {
      expect(stepErrors(step, complete(), TODAY)).toEqual([]);
    }
  });
});

describe('starting estimate', () => {
  it('worked example: BMR 1,749, TDEE 2,405, Navy ≈ 22 %, 1,970 kcal, P160 F55 C210', () => {
    const r = estimate(complete(), TODAY);
    expect(r.ok && r.value).toMatchObject({
      ageYears: 30,
      bmr: 1749,
      tdee: 2405,
      bodyFatPct: 22.1,
      target: { kcal: 1970, deficit: 435, floor: null },
      macros: { proteinG: 160, fatG: 55, carbsG: 210, fibreG: 30 },
    });
  });

  it('an edited target still respects the floors', () => {
    const r = estimate({ ...complete(), kcalOverride: 1400 }, TODAY);
    expect(r.ok && r.value.target).toEqual({ kcal: 1910, deficit: 495, floor: 'max_deficit' });
  });

  it('protein per kg is kept within 1.6–2.2', () => {
    const r = estimate({ ...complete(), proteinGPerKg: 3 }, TODAY);
    expect(r.ok && r.value.macros.proteinG).toBe(175);
  });

  it('needs age, height and weight', () => {
    expect(estimate(emptyDraft(TODAY), TODAY).ok).toBe(false);
  });
});

describe('result', () => {
  it('turns a complete draft into what gets saved', () => {
    const r = toResult(
      {
        ...complete(),
        targetWeightKg: 75,
        strength: { exerciseId: 'leg_press', kg: 100, reps: 8 },
      },
      TODAY,
      'Leg press',
    );
    expect(r).toMatchObject({
      startDate: '2026-12-14',
      programId: 'beginner_alt',
      body: { weightKg: 80, waistCm: 92, neckCm: 38 },
      targets: { kcal: 1970, proteinG: 160, steps: 8000, tdee: 2405 },
      goals: {
        targetWeightKg: 75,
        targetWaistCm: null,
        strength: { label: 'Leg press', kg: 100, reps: 8 },
      },
    });
    expect(toResult(emptyDraft(TODAY), TODAY, null)).toBeNull();
  });
});
