import { localDate as d } from '../domain/localDate';
import { seedPrograms, weekPatternOf } from './programs';
import {
  canUndoSwap,
  planWeek,
  sundayFor,
  swapOptions,
  weekRangeLabel,
  type Override,
} from './weekPlan';

const pattern = weekPatternOf(seedPrograms(), 'beginner_alt');
const START = d('2026-12-14');
const TODAY = d('2026-12-23'); // Wednesday of week 2

const week = (
  sessions: Parameters<typeof planWeek>[0]['sessions'] = [],
  overrides: Override[] = [],
) => planWeek({ pattern, programStart: START, index: 2, today: TODAY, sessions, overrides });

describe('plan week statuses', () => {
  it('week 2 is the split week, Mon–Sat sessions and Sunday rest', () => {
    const w = week();
    expect(w.label).toBe('Split week');
    expect(weekRangeLabel(w.from, w.to)).toBe('21–27/12/2026');
    expect(w.days.map((x) => x.dayId)).toEqual([
      'split_chest_tri',
      'split_back_bi',
      'split_legs_abs',
      'split_shoulders_abs',
      'split_chest_tri_2',
      'split_back_bi_2',
      null,
    ]);
  });

  it('done, missed (never silently done), today, upcoming, rest', () => {
    const w = week([{ date: d('2026-12-21'), program_day_id: 'split_chest_tri', ended_at: 5 }]);
    expect(w.days.map((x) => x.status)).toEqual([
      'done',
      'missed',
      'today',
      'upcoming',
      'upcoming',
      'upcoming',
      'rest',
    ]);
  });

  it('an unfinished session does not count as done', () => {
    const w = week([{ date: d('2026-12-21'), program_day_id: 'split_chest_tri', ended_at: null }]);
    expect(w.days[0]?.status).toBe('missed');
  });

  it('a session moved to Sunday shows on both days', () => {
    const w = week(
      [],
      [
        {
          date: d('2026-12-25'),
          kind: 'moved',
          program_day_id: 'split_chest_tri_2',
          to_date: d('2026-12-27'),
        },
      ],
    );
    expect(w.days[4]).toMatchObject({ status: 'moved', movedTo: '2026-12-27' });
    expect(w.days[6]).toMatchObject({
      dayId: 'split_chest_tri_2',
      status: 'upcoming',
      movedFrom: '2026-12-25',
    });
  });

  it('a skipped session is shown as skipped', () => {
    const w = week(
      [],
      [{ date: d('2026-12-22'), kind: 'skipped', program_day_id: 'split_back_bi', to_date: null }],
    );
    expect(w.days[1]?.status).toBe('skipped');
  });

  it('move to Sunday only when allowed', () => {
    const w = week();
    expect(sundayFor(w, w.days[4]!, TODAY)).toBe('2026-12-27');
    expect(sundayFor(w, w.days[6]!, TODAY)).toBeNull(); // rest day
    const taken = week(
      [],
      [
        {
          date: d('2026-12-25'),
          kind: 'moved',
          program_day_id: 'split_chest_tri_2',
          to_date: d('2026-12-27'),
        },
      ],
    );
    expect(sundayFor(taken, taken.days[5]!, TODAY)).toBeNull(); // Sunday already used
    expect(sundayFor(w, w.days[4]!, d('2026-12-28'))).toBeNull(); // week over
  });

  it('week ranges across months', () => {
    expect(weekRangeLabel(d('2026-12-28'), d('2027-01-03'))).toBe('28/12/2026–03/01/2027');
  });
});

describe('swapping two workouts in a week', () => {
  const swap = (a: string, aDay: string, b: string, bDay: string): Override[] => [
    { date: d(a), kind: 'swapped', program_day_id: bDay, to_date: d(b) },
    { date: d(b), kind: 'swapped', program_day_id: aDay, to_date: d(a) },
  ];
  const monTue = swap('2026-12-21', 'split_chest_tri', '2026-12-22', 'split_back_bi');

  it('puts each workout on the other day, with normal statuses', () => {
    const w = week([], monTue);
    expect(w.days[0]).toMatchObject({
      dayId: 'split_back_bi',
      status: 'missed',
      swappedWith: '2026-12-22',
    });
    expect(w.days[1]).toMatchObject({
      dayId: 'split_chest_tri',
      status: 'missed',
      swappedWith: '2026-12-21',
    });
    expect(w.days[2]?.swappedWith).toBeNull();
  });

  it('the swapped workout counts as done on its new day', () => {
    const w = week(
      [{ date: d('2026-12-21'), program_day_id: 'split_back_bi', ended_at: 5 }],
      monTue,
    );
    expect(w.days[0]?.status).toBe('done');
    expect(canUndoSwap(w, w.days[0]!)).toBe(false);
    expect(canUndoSwap(w, w.days[1]!)).toBe(false);
    expect(canUndoSwap(week([], monTue), week([], monTue).days[1]!)).toBe(true);
  });

  it('offers missed and upcoming days, never done, rest or the day itself', () => {
    // Today Wed 23/12: Mon missed, Tue done.
    const w = week([{ date: d('2026-12-22'), program_day_id: 'split_back_bi', ended_at: 5 }]);
    expect(swapOptions(w, w.days[2]!, TODAY).map((x) => x.date)).toEqual([
      '2026-12-21',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
    ]);
    expect(swapOptions(w, w.days[1]!, TODAY)).toEqual([]); // done
    expect(swapOptions(w, w.days[6]!, TODAY)).toEqual([]); // rest
    // From a missed day: only today or later (two missed days swapping changes nothing).
    expect(swapOptions(w, w.days[0]!, TODAY).map((x) => x.date)).toEqual([
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
    ]);
  });

  it('a swapped, skipped or moved day is not offered and cannot start a swap', () => {
    const w = week(
      [],
      [
        ...monTue,
        {
          date: d('2026-12-24'),
          kind: 'skipped',
          program_day_id: 'split_shoulders_abs',
          to_date: null,
        },
        {
          date: d('2026-12-25'),
          kind: 'moved',
          program_day_id: 'split_chest_tri_2',
          to_date: d('2026-12-27'),
        },
      ],
    );
    expect(swapOptions(w, w.days[2]!, TODAY).map((x) => x.date)).toEqual(['2026-12-26']);
    expect(swapOptions(w, w.days[0]!, TODAY)).toEqual([]);
    expect(swapOptions(w, w.days[6]!, TODAY)).toEqual([]); // Sunday holds the moved session
    // A swapped day can't move to Sunday (undo the swap first).
    expect(sundayFor(week([], monTue), week([], monTue).days[1]!, TODAY)).toBeNull();
  });

  it('only this week: last week and next week offer no swaps', () => {
    const w = week();
    expect(swapOptions(w, w.days[3]!, d('2026-12-30'))).toEqual([]);
    expect(swapOptions(w, w.days[3]!, d('2026-12-18'))).toEqual([]);
  });
});
