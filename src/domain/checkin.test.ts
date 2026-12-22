import {
  adaptiveTdee,
  applyCheckin,
  isPlateau,
  targetRatePct,
  weeklyRecommendation,
  type DayIntake,
} from './checkin';
import { addDays, localDate as d } from './localDate';
import { kcalFromMacros, macroTargets } from './macros';

const END = d('2027-01-03');
const win = (n: number) => ({ from: addDays(END, 1 - n), to: END, days: n });

function days(n: number, kcal: (i: number) => number | null): DayIntake[] {
  return Array.from({ length: n }, (_, i) => ({ date: addDays(END, i - n + 1), kcal: kcal(i) }));
}

describe('adaptive TDEE (§5)', () => {
  it('back-calculates from intake and trend change, blended 50/50', () => {
    const r = adaptiveTdee({
      intake: days(14, () => 2000),
      trendStartKg: 80,
      trendEndKg: 79,
      tdeePrev: 2405,
      window: win(14),
    });
    expect(r).toEqual({
      ok: true,
      value: { tdeeBack: 2550, tdeeUsed: 2478, loggedDays: 14, days: 14 },
    });
  });

  it('zero logs → reason, no change', () => {
    const r = adaptiveTdee({
      intake: days(14, () => null),
      window: win(14),
      trendStartKg: 80,
      trendEndKg: 80,
      tdeePrev: 2405,
    });
    expect(r).toEqual({ ok: false, reason: 'Need 14 days of food logs (have 0)' });
  });

  it('missing days: needs ≥ 14 logged and ≥ 80 % of the window', () => {
    const twelve = adaptiveTdee({
      intake: days(14, (i) => (i < 12 ? 2000 : null)),
      trendStartKg: 80,
      trendEndKg: 79.5,
      tdeePrev: 2400,
      window: win(14),
    });
    expect(twelve.ok).toBe(false);
    const sparse = adaptiveTdee({
      intake: days(20, (i) => (i < 15 ? 2000 : null)),
      trendStartKg: 80,
      trendEndKg: 79.5,
      tdeePrev: 2400,
      window: win(20),
    });
    expect(sparse).toEqual({
      ok: false,
      reason: 'Log at least 80 % of days so the estimate is reliable',
    });
  });

  it('counts the window, not the rows: gaps in the intake array are missing days', () => {
    const gappy = days(20, () => 2000).filter((_, i) => i % 4 !== 0); // 15 rows of 20 days
    const r = adaptiveTdee({
      intake: gappy,
      window: win(20),
      trendStartKg: 80,
      trendEndKg: 79.5,
      tdeePrev: 2400,
    });
    expect(r).toEqual({
      ok: false,
      reason: 'Log at least 80 % of days so the estimate is reliable',
    });
  });

  it('ignores rows outside the window', () => {
    const extra = [...days(14, () => 2000), { date: addDays(END, 1), kcal: 5000 }];
    const r = adaptiveTdee({
      intake: extra,
      window: win(14),
      trendStartKg: 80,
      trendEndKg: 79,
      tdeePrev: 2405,
    });
    expect(r.ok && r.value.tdeeBack).toBe(2550);
  });

  it('pauses when creatine started in the window or the 14 days before it', () => {
    const run = (daysBeforeEnd: number) =>
      adaptiveTdee({
        intake: days(28, () => 2000),
        window: win(28),
        trendStartKg: 80,
        trendEndKg: 80.6,
        tdeePrev: 2400,
        events: [{ date: addDays(END, -daysBeforeEnd), kind: 'creatine_start' }],
      }).ok;
    expect(run(10)).toBe(false);
    expect(run(20)).toBe(false); // inside a 28-day window: water gain is in the trend
    expect(run(40)).toBe(false); // 13 days before the window starts
    expect(run(45)).toBe(true); // long enough ago
  });
});

describe('weekly recommendation (§6)', () => {
  const base = {
    loggedDaysThisWeek: 7,
    waists: null,
    mainLiftE1rmUp: false,
    currentDeficit: 300,
  } as const;

  it('1. under 6 logged days → log more, no change', () => {
    expect(weeklyRecommendation({ ...base, loggedDaysThisWeek: 5, weeklyRates: [] }).kind).toBe(
      'log_more',
    );
  });

  it('2. losing > 1 %/week for 2 weeks after week 2 → +150', () => {
    const r = weeklyRecommendation({
      ...base,
      weeklyRates: [
        { weekIndex: 3, ratePct: -1.2 },
        { weekIndex: 4, ratePct: -1.1 },
      ],
    });
    expect(r).toMatchObject({ kind: 'increase', kcalDelta: 150 });
  });

  it('ignores fast loss in the first 2 weeks (water weight)', () => {
    const r = weeklyRecommendation({
      ...base,
      weeklyRates: [
        { weekIndex: 1, ratePct: -1.5 },
        { weekIndex: 2, ratePct: -1.2 },
      ],
    });
    expect(r.kind).toBe('keep');
  });

  const slow = [
    { weekIndex: 5, ratePct: -0.1 },
    { weekIndex: 6, ratePct: -0.2 },
  ];

  it('3a. slow loss but waist down and strength up → recomposition, no change', () => {
    const r = weeklyRecommendation({
      ...base,
      weeklyRates: slow,
      waists: [92, 91.4],
      mainLiftE1rmUp: true,
    });
    expect(r).toMatchObject({ kind: 'recomposition', kcalDelta: 0 });
  });

  it('3b. slow loss with room in the deficit → −150', () => {
    const r = weeklyRecommendation({ ...base, weeklyRates: slow, waists: [92, 91.8] });
    expect(r).toMatchObject({ kind: 'decrease', kcalDelta: -150 });
  });

  it('3c. slow loss with the deficit near 500 → add steps, keep kcal', () => {
    const r = weeklyRecommendation({ ...base, weeklyRates: slow, currentDeficit: 400 });
    expect(r).toMatchObject({ kind: 'add_activity', kcalDelta: 0, stepsDelta: 1000 });
  });

  it('only compares consecutive weeks', () => {
    const r = weeklyRecommendation({
      ...base,
      weeklyRates: [
        { weekIndex: 3, ratePct: -1.2 },
        { weekIndex: 5, ratePct: -1.1 },
      ],
    });
    expect(r.kind).toBe('keep');
  });

  it('4. otherwise keep', () => {
    expect(
      weeklyRecommendation({ ...base, weeklyRates: [{ weekIndex: 5, ratePct: -0.5 }] }).kind,
    ).toBe('keep');
  });

  it('target rate is 0.5–0.75 %/week, ≤ 0.5 once lean', () => {
    expect(targetRatePct(22)).toEqual({ min: 0.5, max: 0.75 });
    expect(targetRatePct(14)).toEqual({ min: 0.25, max: 0.5 });
  });
});

describe('applying a check-in', () => {
  const macros = macroTargets({ kcal: 1970, weightKg: 80, heightCm: 175 });
  const rec = (kcalDelta: number) =>
    weeklyRecommendation({
      loggedDaysThisWeek: 7,
      weeklyRates:
        kcalDelta < 0
          ? [
              { weekIndex: 5, ratePct: -0.1 },
              { weekIndex: 6, ratePct: -0.1 },
            ]
          : [],
      waists: null,
      mainLiftE1rmUp: false,
      currentDeficit: 300,
    });

  it('−150 lowers kcal and carbs/fat, protein unchanged', () => {
    const r = applyCheckin({
      tdee: 2300,
      bmr: 1749,
      currentKcal: 1970,
      currentMacros: macros,
      weightKg: 80,
      recommendation: rec(-150),
    });
    expect(r.recommendation.kind).toBe('decrease');
    expect(r.kcal).toBe(1820);
    expect(r.macros.proteinG).toBe(macros.proteinG);
    expect(Math.abs(kcalFromMacros(r.macros) - 1820)).toBeLessThanOrEqual(10);
  });

  it('a higher TDEE pulls the target back inside the 500 kcal cap', () => {
    const r = applyCheckin({
      tdee: 2600,
      bmr: 1749,
      currentKcal: 1970,
      currentMacros: macros,
      weightKg: 80,
      recommendation: rec(0),
    });
    expect(r.kcal).toBe(2100);
    expect(r.deficit).toBe(500);
    expect(r.floor).toBe('max_deficit');
  });

  it('a cut blocked by the BMR floor becomes "add steps"', () => {
    const r = applyCheckin({
      tdee: 2200,
      bmr: 1749,
      currentKcal: 1750,
      currentMacros: macros,
      weightKg: 80,
      recommendation: rec(-150),
    });
    expect(r.recommendation).toMatchObject({ kind: 'add_activity', stepsDelta: 1000 });
    expect(r.kcal).toBe(1750);
  });
});

describe('plateau (§7)', () => {
  const plateau = {
    trend21dRatePctPerWeek: 0.05,
    loggingAdherence: 0.9,
    waists: [90, 90.2] as const,
    events: [],
    date: END,
  };
  it('flags a real plateau', () => {
    expect(isPlateau(plateau)).toBe(true);
  });
  it('not when something explains it', () => {
    expect(isPlateau({ ...plateau, events: [{ date: addDays(END, -3), kind: 'illness' }] })).toBe(
      false,
    );
    expect(isPlateau({ ...plateau, loggingAdherence: 0.7 })).toBe(false);
    expect(isPlateau({ ...plateau, waists: [91, 90] })).toBe(false);
    expect(isPlateau({ ...plateau, waists: null })).toBe(false);
  });
});
