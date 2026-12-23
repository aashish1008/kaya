import { buildCheckin, liftsUpSince, type CheckinBuildInput } from './weekly';
import { addDays, localDate as d, type LocalDate } from './localDate';
import { fail, ok } from './result';

// Program start Mon 14/12/2026; first adaptive update Sun 10/01/2027 (ALGORITHMS decisions §5).
const START = d('2026-12-14');
const CHECKIN = d('2027-01-10');
const WINDOW = ok({
  from: d('2026-12-21'),
  to: d('2027-01-09'),
  days: 20,
  trendFrom: d('2026-12-21'),
  trendTo: CHECKIN,
});

const everyDay = <T>(from: LocalDate, to: LocalDate, f: (date: LocalDate, i: number) => T): T[] => {
  const out: T[] = [];
  for (let i = 0, x = from; x <= to; i++, x = addDays(x, 1)) out.push(f(x, i));
  return out;
};

function input(over: Partial<CheckinBuildInput> = {}): CheckinBuildInput {
  return {
    checkinDate: CHECKIN,
    reviewWeeks: [3, 4],
    window: WINDOW,
    weights: everyDay(START, CHECKIN, (date) => ({ date, weightKg: 80 })),
    intake: everyDay(START, addDays(CHECKIN, -1), (date) => ({ date, kcal: 2000 })),
    waists: [
      { date: START, cm: 92 },
      { date: d('2027-01-03'), cm: 92 },
    ],
    lifts: [],
    events: [],
    targets: {
      kcal: 2000,
      proteinG: 160,
      carbsG: 215,
      fatG: 55,
      fibreG: 30,
      steps: 8000,
      tdee: 2405,
    },
    bmr: 1749,
    ...over,
  };
}

describe('weekly check-in (§5–7 together)', () => {
  it('flat weight for 2 weeks with full logs: new maintenance from logs and eat 150 kcal less', () => {
    const c = buildCheckin(input());
    expect(c.reviewWeeks).toEqual([3, 4]);
    expect(c.trendKg).toBe(80);
    expect(c.weekRatePct).toBe(0);
    expect(c.daysLogged).toBe(7);
    expect(c.avgKcal).toBe(2000);
    expect(c.waistCm).toBe(92);
    expect(c.waistChangeCm).toBe(0);
    // §5: tdeeBack = 2000 − 0; used = ½·2405 + ½·2000 = 2202.5 → 2203.
    expect(c.maintenance).toBe(2203);
    expect(c.maintenanceFromLogs).toBe(true);
    expect(c.recommendation.kind).toBe('decrease');
    expect(c.kcal).toBe(1850);
    expect(c.macros.proteinG).toBe(160);
    expect(c.steps).toBe(8000);
    // §7: flat 21-day trend, full logs, waist unchanged, no events.
    expect(c.plateau).toBe(true);
  });

  it('before 14 full days after week 1: keeps the starting maintenance and says why', () => {
    const c = buildCheckin(
      input({
        checkinDate: d('2027-01-03'),
        reviewWeeks: [2, 3],
        window: fail(
          'Maintenance updates from your logs once 14 full days after week 1 are logged',
        ),
      }),
    );
    expect(c.maintenance).toBe(2405);
    expect(c.maintenanceFromLogs).toBe(false);
    expect(c.maintenanceNote).toMatch(/14 full days/);
  });

  it('fewer than 6 of the last 7 days logged: log more first, no change', () => {
    const c = buildCheckin(
      input({
        intake: everyDay(START, addDays(CHECKIN, -1), (date, i) => ({
          date,
          kcal: i % 7 < 5 ? 2000 : null,
        })),
      }),
    );
    expect(c.recommendation.kind).toBe('log_more');
    expect(c.kcal).toBe(2000);
  });

  it('flat weight but waist down 0.5 cm and a main lift up since the last measurement: recomposition', () => {
    const c = buildCheckin(
      input({
        waists: [
          { date: START, cm: 92 },
          { date: d('2027-01-03'), cm: 92 },
          { date: CHECKIN, cm: 91.5 },
        ],
        lifts: [
          [
            { date: d('2026-12-28'), e1rm: 50 },
            { date: d('2027-01-06'), e1rm: 52.5 },
          ],
        ],
      }),
    );
    expect(c.recommendation.kind).toBe('recomposition');
    expect(c.kcal).toBe(2000);
    expect(c.waistChangeCm).toBe(-0.5);
  });

  it('losing over 1 % a week for 2 weeks after week 2: add 150 kcal', () => {
    // A steady 0.2 kg a day drop: the trend loses well over 1 % a week by weeks 3–4.
    const weights = everyDay(START, CHECKIN, (date, i) => ({ date, weightKg: 90 - i * 0.2 }));
    const c = buildCheckin(input({ weights }));
    expect(c.weekRatePct).toBeLessThan(-1);
    expect(c.recommendation.kind).toBe('increase');
    // 2,000 + 150 = 2,150, then the 500 kcal cap against the new maintenance (2,826 from the
    // logs) raises it to 2,330, and the summary says so.
    expect(c.maintenance).toBe(2826);
    expect(c.kcal).toBe(2330);
    expect(c.floor).toBe('max_deficit');
  });

  it('no weigh-ins: no trend, no rate, and still a recommendation from logging', () => {
    const c = buildCheckin(input({ weights: [] }));
    expect(c.trendKg).toBeNull();
    expect(c.weekRatePct).toBeNull();
    expect(c.recommendation.kind).toBe('keep');
  });
});

describe('fitness review fixes', () => {
  it('no recent weigh-ins: no rates, no new maintenance and no cut (a carried-forward trend is not flat weight)', () => {
    const c = buildCheckin(input({ weights: [{ date: START, weightKg: 80 }] }));
    expect(c.weekRatePct).toBeNull();
    expect(c.maintenanceFromLogs).toBe(false);
    expect(c.maintenance).toBe(2405);
    expect(c.plateau).toBe(false);
    expect(c.recommendation.kind).toBe('keep');
  });

  it('a week without a weigh-in gives no rate for that week only', () => {
    const weights = everyDay(START, CHECKIN, (date) => ({ date, weightKg: 80 })).filter(
      (w) => w.date <= d('2026-12-27') || w.date > d('2027-01-03'),
    );
    const c = buildCheckin(input({ weights }));
    expect(c.weekRatePct).toBe(0);
    // Only one reviewed week has a rate, so rule 3 (2 weeks) cannot fire.
    expect(c.recommendation.kind).toBe('keep');
  });

  it('steps never go past 10,000; at the cap the extra activity is a 30-minute walk', () => {
    const c = buildCheckin(
      input({
        targets: { ...input().targets, kcal: 1750, steps: 10000 },
      }),
    );
    expect(c.recommendation.kind).toBe('add_activity');
    expect(c.steps).toBe(10000);
    expect(c.recommendation.stepsDelta).toBe(0);
    expect(c.recommendation.message).toMatch(/30-minute/);
  });

  it('an old waist drop does not keep "recomposition" on week after week', () => {
    const c = buildCheckin(
      input({
        waists: [
          { date: START, cm: 92.5 },
          { date: d('2026-12-20'), cm: 92 },
        ],
        lifts: [
          [
            { date: d('2026-12-14'), e1rm: 50 },
            { date: d('2027-01-06'), e1rm: 52.5 },
          ],
        ],
      }),
    );
    expect(c.recommendation.kind).toBe('decrease');
  });

  it('reports when a floor or the 500 kcal cap set the calories', () => {
    const c = buildCheckin(input({ targets: { ...input().targets, kcal: 1500 } }));
    expect(c.floor).not.toBeNull();
    expect(c.kcal).toBeGreaterThan(1500);
  });

  it('creatine started in the window pauses the maintenance update', () => {
    const c = buildCheckin(input({ events: [{ date: d('2027-01-02'), kind: 'creatine_start' }] }));
    expect(c.maintenanceFromLogs).toBe(false);
    expect(c.maintenanceNote).toMatch(/[Cc]reatine/);
  });

  it('ignores lifts and weigh-ins after the check-in date (a late check-in)', () => {
    const c = buildCheckin(
      input({
        weights: [
          ...everyDay(START, CHECKIN, (date) => ({ date, weightKg: 80 })),
          { date: d('2027-01-12'), weightKg: 70 },
        ],
        waists: [
          { date: d('2027-01-03'), cm: 92 },
          { date: CHECKIN, cm: 91.5 },
        ],
        lifts: [
          [
            { date: d('2027-01-02'), e1rm: 50 },
            { date: d('2027-01-12'), e1rm: 60 },
          ],
        ],
      }),
    );
    expect(c.trendKg).toBe(80);
    expect(c.recommendation.kind).not.toBe('recomposition');
  });

  it('when calories stay the same, protein, carbs and fat stay exactly as they were', () => {
    // Macros that add up to 1,900 kcal against a 2,000 target must not be "rebalanced" on keep.
    const c = buildCheckin(
      input({
        weights: [{ date: START, weightKg: 80 }],
        targets: { ...input().targets, proteinG: 150, carbsG: 190, fatG: 60 },
      }),
    );
    expect(c.recommendation.kind).toBe('keep');
    expect(c.kcal).toBe(2000);
    expect(c.macros).toEqual({ proteinG: 150, carbsG: 190, fatG: 60, fibreG: 30 });
  });

  it('keeps the trend a week before for the snapshot', () => {
    expect(buildCheckin(input()).trendWeekAgoKg).toBe(80);
  });

  it('plateau is false when logging is under 80 %', () => {
    const c = buildCheckin(
      input({
        intake: everyDay(START, addDays(CHECKIN, -1), (date, i) => ({
          date,
          kcal: i % 2 ? 2000 : null,
        })),
      }),
    );
    expect(c.plateau).toBe(false);
  });
});

describe('main lift stronger since a date', () => {
  const since = d('2027-01-03');
  it('true when any lift beats its best from before', () => {
    expect(
      liftsUpSince(
        [
          [{ date: d('2026-12-28'), e1rm: 60 }],
          [
            { date: d('2026-12-28'), e1rm: 50 },
            { date: d('2027-01-05'), e1rm: 51 },
          ],
        ],
        since,
      ),
    ).toBe(true);
  });
  it('false when equal, when only new data, or when nothing before', () => {
    expect(
      liftsUpSince(
        [
          [
            { date: d('2026-12-28'), e1rm: 50 },
            { date: d('2027-01-05'), e1rm: 50 },
          ],
        ],
        since,
      ),
    ).toBe(false);
    expect(liftsUpSince([[{ date: d('2027-01-05'), e1rm: 50 }]], since)).toBe(false);
    expect(liftsUpSince([], since)).toBe(false);
  });
});
