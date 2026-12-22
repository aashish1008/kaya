import { plannedVolume } from './prescription';
import { fitWeek, sessionSeconds, type FitDay, type FitItem } from './sessionFit';
import { volumeBand, type Muscle } from './volume';

const it_ = (
  key: string,
  sets: number,
  rest_sec: number,
  mechanic: 'compound' | 'isolation',
  primary: Muscle,
  secondary: Muscle[] = [],
): FitItem => ({ key, sets, rest_sec, mechanic, muscles: { primary, secondary } });

const day = (dayId: string, items: FitItem[], more: Partial<FitDay> = {}): FitDay => ({
  dayId,
  times: 1,
  fixed: false,
  items,
  ...more,
});
// Shaped like the beginner split leg day.
const legs = (): FitDay =>
  day('legs', [
    it_('legpress', 3, 150, 'compound', 'quads', ['glutes']),
    it_('rdl', 3, 150, 'compound', 'hamstrings', ['glutes', 'back']),
    it_('legext', 2, 75, 'isolation', 'quads'),
    it_('legcurl', 2, 75, 'isolation', 'hamstrings'),
    it_('calf', 3, 60, 'isolation', 'calves'),
    it_('kneeraise', 3, 60, 'isolation', 'abs'),
  ]);
const GROW = { grow: true };

// Shaped like the beginner Full Body A / B days.
const fbA = (): FitDay => ({
  dayId: 'fb_a',
  times: 2,
  fixed: false,
  items: [
    it_('press', 3, 120, 'compound', 'chest', ['triceps', 'front_delts']),
    it_('pulldown', 3, 120, 'compound', 'back', ['biceps']),
    it_('legpress', 3, 150, 'compound', 'quads', ['glutes']),
    it_('ohp', 2, 120, 'compound', 'front_delts', ['triceps', 'side_delts']),
    it_('curl', 2, 60, 'isolation', 'biceps'),
    it_('pushdown', 2, 60, 'isolation', 'triceps'),
    it_('plank', 3, 60, 'isolation', 'abs'),
  ],
});
const fbB = (fixed = false): FitDay => ({
  dayId: 'fb_b',
  times: 1,
  fixed,
  items: [
    it_('incline', 3, 120, 'compound', 'chest', ['front_delts', 'triceps']),
    it_('row', 3, 120, 'compound', 'back', ['biceps', 'rear_delts']),
    it_('rdl', 3, 150, 'compound', 'hamstrings', ['glutes']),
    it_('pec', 2, 75, 'isolation', 'chest'),
    it_('icurl', 2, 60, 'isolation', 'biceps'),
    it_('ext', 2, 60, 'isolation', 'triceps'),
    it_('knee', 3, 60, 'isolation', 'abs'),
  ],
});

const apply = (days: FitDay[], fit: ReturnType<typeof fitWeek>): FitDay[] =>
  days.map((d) => ({
    ...d,
    items: d.items.map((i) => ({ ...i, sets: fit.get(d.dayId)?.get(i.key) ?? i.sets })),
  }));
const sets = (d: FitDay, key: string) => d.items.find((i) => i.key === key)?.sets;
const volume = (days: FitDay[]) =>
  plannedVolume(days.flatMap((d) => d.items.map((i) => ({ ...i, times: d.times }))));

describe('session length', () => {
  it('sessionSeconds = 5 min warm-up + each set × (45 s + rest)', () => {
    expect(
      sessionSeconds([
        { sets: 3, rest_sec: 120 },
        { sets: 2, rest_sec: 60 },
      ]),
    ).toBe(300 + 3 * 165 + 2 * 105);
    expect(sessionSeconds(fbA().items)).toBe(2940); // 49 min
  });
});

describe('fitting suggested days to the workout length (§17): trimming', () => {
  it('at 45 min trims abs then arm sets and keeps every compound', () => {
    const [a] = apply([fbA(), fbB()], fitWeek([fbA(), fbB()], 45, 'beginner', GROW));
    expect(sessionSeconds(a!.items)).toBeLessThanOrEqual(45 * 60);
    expect(sets(a!, 'plank')).toBeLessThan(3);
    for (const k of ['press', 'pulldown', 'legpress', 'ohp'])
      expect(sets(a!, k)).toBe(sets(fbA(), k));
  });

  it('removes abs sets before arm sets', () => {
    const d = {
      ...fbA(),
      items: fbA().items.map((i) => (i.key === 'ohp' ? { ...i, sets: 3 } : i)),
    };
    const [a] = apply([d, fbB()], fitWeek([d, fbB()], 50, 'beginner', GROW));
    expect(sets(a!, 'plank')).toBe(2);
    expect(sets(a!, 'curl')).toBe(2);
    expect(sets(a!, 'pushdown')).toBe(2);
  });

  it('never cuts the first compound, isolation below 1, or a main muscle below its minimum', () => {
    const tight = day('tight', [
      it_('squat', 4, 180, 'compound', 'quads'),
      it_('legpress', 4, 180, 'compound', 'quads'),
      it_('bench', 4, 180, 'compound', 'chest'),
      it_('curl', 1, 60, 'isolation', 'biceps'),
      it_('calf', 3, 60, 'isolation', 'calves'),
    ]);
    const [d] = apply([tight], fitWeek([tight], 45, 'beginner', GROW));
    expect(sets(d!, 'squat')).toBe(4);
    expect(sets(d!, 'curl')).toBe(1);
    expect(sets(d!, 'calf')).toBe(3);
    expect(sets(d!, 'bench')).toBe(4);
    expect(sets(d!, 'legpress')).toBe(2);
    expect(sessionSeconds(d!.items)).toBeGreaterThan(45 * 60);
  });

  it('keeps every compound at 2 sets or more', () => {
    const upper = day('upper', [
      it_('bench', 4, 180, 'compound', 'chest', ['triceps']),
      it_('pullup', 3, 150, 'compound', 'back', ['biceps']),
      it_('cgbench', 3, 150, 'compound', 'triceps', ['chest']),
    ]);
    const [d] = apply([upper], fitWeek([upper], 45, 'advanced', GROW));
    expect(d!.items.every((i) => i.sets >= 2)).toBe(true);
  });

  it('helper muscles only block a cut that takes them under 4 sets a week', () => {
    const ul = day('ul', [
      it_('bench', 4, 180, 'compound', 'chest', ['triceps']),
      it_('row', 4, 150, 'compound', 'back', ['biceps']),
      it_('ohp', 3, 150, 'compound', 'front_delts', ['triceps']),
      it_('pullup', 3, 150, 'compound', 'back', ['biceps']),
      it_('dips', 3, 120, 'compound', 'chest', ['triceps']),
    ]);
    const before = sessionSeconds(ul.items);
    // Triceps sit at 5 helper sets (under the band minimum of 6) but above 4, so cuts go ahead.
    const [d] = apply([ul], fitWeek([ul], 45, 'beginner', GROW));
    expect(sessionSeconds(d!.items)).toBeLessThan(before);
  });

  it('a day with no compound can still be trimmed', () => {
    const arms = day('arms', [
      it_('curl', 4, 60, 'isolation', 'biceps'),
      it_('ext', 4, 60, 'isolation', 'triceps'),
      it_('crunch', 6, 60, 'isolation', 'abs'),
      it_('raise', 6, 60, 'isolation', 'side_delts'),
      it_('fly', 6, 75, 'isolation', 'chest'),
      it_('curl2', 6, 60, 'isolation', 'biceps'),
    ]);
    const [d] = apply([arms], fitWeek([arms], 45, 'beginner', GROW));
    expect(sessionSeconds(d!.items)).toBeLessThan(sessionSeconds(arms.items));
  });
});

describe('fitting suggested days to the workout length (§17): growing', () => {
  it('a 60 min budget grows Full Body A within the band maximum', () => {
    const days = apply([fbA(), fbB()], fitWeek([fbA(), fbB()], 60, 'beginner', GROW));
    expect(sessionSeconds(days[0]!.items)).toBeGreaterThan(sessionSeconds(fbA().items));
    expect(sessionSeconds(days[0]!.items)).toBeLessThanOrEqual(60 * 60);
    const v = volume(days);
    for (const [m, n] of Object.entries(v) as [Muscle, number][]) {
      const before = volume([fbA(), fbB()])[m] ?? 0;
      if (n > before) expect(n).toBeLessThanOrEqual(volumeBand('beginner', m).max);
    }
  });

  it('the beginner leg day at 60 min never pushes isolation past 4 sets or a muscle past 4 direct sets', () => {
    const [d] = apply([legs()], fitWeek([legs()], 60, 'beginner', GROW));
    expect(d!.items.filter((i) => i.mechanic === 'isolation').every((i) => i.sets <= 4)).toBe(true);
    expect(sets(d!, 'legext')).toBe(2); // quads already at 5 direct sets: no more
    expect(sets(d!, 'legcurl')).toBe(2);
    expect(sets(d!, 'legpress')).toBe(3);
  });

  it('adds compound sets before isolation sets', () => {
    const d = day('d', [
      it_('fly', 1, 75, 'isolation', 'chest'),
      it_('press', 2, 120, 'compound', 'chest'),
    ]);
    const [x] = apply([d], fitWeek([d], 60, 'beginner', GROW));
    expect(sets(x!, 'press')).toBe(3); // one set fits under the 4-direct-set cap
    expect(sets(x!, 'fly')).toBe(1);
  });

  it('never adds sets to abs', () => {
    const coreDay = day('core', [it_('crunch', 2, 60, 'isolation', 'abs')]);
    const [d] = apply([coreDay], fitWeek([coreDay], 60, 'advanced', GROW));
    expect(sets(d!, 'crunch')).toBe(2);
  });

  it('cardio and light days are only ever trimmed', () => {
    const light = day('light', [it_('curl', 2, 60, 'isolation', 'biceps')], { trimOnly: true });
    expect(fitWeek([light], 90, 'beginner', GROW).get('light')?.get('curl')).toBe(2);
  });

  it('nothing grows when growing is off (beginner weeks 1–4, or a 45 min budget)', () => {
    const fit = fitWeek([fbA(), fbB()], 90, 'beginner', { grow: false });
    expect(apply([fbA(), fbB()], fit)).toEqual([fbA(), fbB()]);
  });

  it('a helper muscle above its band does not stop the main muscle growing', () => {
    const busyBack = day('back', [
      it_('row', 5, 120, 'compound', 'back'),
      it_('pulldown', 5, 120, 'compound', 'back'),
      it_('rdl', 2, 150, 'compound', 'hamstrings', ['back']),
    ]);
    const [d] = apply([busyBack], fitWeek([busyBack], 90, 'beginner', GROW));
    expect(sets(d!, 'rdl')).toBeGreaterThan(2);
  });

  it('spare weekly volume is shared between days, not taken by the first', () => {
    const a = day('a', [it_('squat', 2, 150, 'compound', 'quads')]);
    const b = day('b', [it_('legpress', 2, 150, 'compound', 'quads')]);
    const [x, y] = apply([a, b], fitWeek([a, b], 60, 'beginner', GROW));
    expect(sets(x!, 'squat')).toBe(sets(y!, 'legpress'));
  });

  it('grows a day exactly 10 min under budget, not one 1 s closer', () => {
    // 300 + 2 × 195 + (45 + rest): 600 s under 60 min when rest = 2265.
    const at = day('at', [
      it_('squat', 2, 150, 'compound', 'quads'),
      it_('x', 1, 2265, 'isolation', 'calves'),
    ]);
    const near = day('near', [
      it_('squat', 2, 150, 'compound', 'quads'),
      it_('x', 1, 2266, 'isolation', 'calves'),
    ]);
    expect(sessionSeconds(at.items)).toBe(3000);
    expect(fitWeek([at], 60, 'beginner', GROW).get('at')?.get('squat')).toBeGreaterThan(2);
    expect(fitWeek([near], 60, 'beginner', GROW).get('near')?.get('squat')).toBe(2);
  });

  it('fixed (customised) days are unchanged but count toward volume', () => {
    expect(fitWeek([fbA(), fbB(true)], 90, 'beginner', GROW).has('fb_b')).toBe(false);
  });
});
