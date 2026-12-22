import { localDate as d } from '../domain/localDate';
import { seedPrograms, weekPatternOf } from './programs';
import { planWeek, sundayFor, weekRangeLabel, type Override } from './weekPlan';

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
