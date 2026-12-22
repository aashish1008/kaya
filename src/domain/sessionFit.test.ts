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

describe('fitting suggested days to the workout length (§17)', () => {
  it('at 45 min trims abs then arm sets and keeps every compound', () => {
    const [a] = apply([fbA(), fbB()], fitWeek([fbA(), fbB()], 45, 'beginner'));
    expect(sessionSeconds(a!.items)).toBeLessThanOrEqual(45 * 60);
    expect(sets(a!, 'plank')).toBeLessThan(3);
    for (const k of ['press', 'pulldown', 'legpress', 'ohp'])
      expect(sets(a!, k)).toBe(sets(fbA(), k));
  });

  it('removes abs sets before arm sets', () => {
    // A small cut: one abs set covers it.
    const day = {
      ...fbA(),
      items: fbA().items.map((i) => (i.key === 'ohp' ? { ...i, sets: 3 } : i)),
    };
    const [a] = apply([day, fbB()], fitWeek([day, fbB()], 50, 'beginner'));
    expect(sets(a!, 'plank')).toBe(2);
    expect(sets(a!, 'curl')).toBe(2);
    expect(sets(a!, 'pushdown')).toBe(2);
  });

  it('never goes below 1 set or below a muscle band minimum', () => {
    // 57 min, over a 45 min budget; calves and chest are already under their minimum.
    const tight: FitDay = {
      dayId: 'tight',
      times: 1,
      fixed: false,
      items: [
        it_('squat', 4, 180, 'compound', 'quads'),
        it_('legpress', 4, 180, 'compound', 'quads'),
        it_('bench', 4, 180, 'compound', 'chest'),
        it_('curl', 1, 60, 'isolation', 'biceps'),
        it_('calf', 3, 60, 'isolation', 'calves'),
      ],
    };
    const [d] = apply([tight], fitWeek([tight], 45, 'beginner'));
    expect(sets(d!, 'squat')).toBe(4); // first compound untouched
    expect(sets(d!, 'curl')).toBe(1); // never below 1
    expect(sets(d!, 'calf')).toBe(3); // already under its minimum: not cut further
    expect(sets(d!, 'bench')).toBe(4);
    expect(sets(d!, 'legpress')).toBe(2); // quads stop at their minimum of 6
    expect(sessionSeconds(d!.items)).toBeGreaterThan(45 * 60);
  });

  it('a 60 min budget grows Full Body A to between 50 and 60 min within the band maximum', () => {
    const days = apply([fbA(), fbB()], fitWeek([fbA(), fbB()], 60, 'beginner'));
    const secs = sessionSeconds(days[0]!.items);
    expect(secs).toBeGreaterThan(50 * 60);
    expect(secs).toBeLessThanOrEqual(60 * 60);
    const v = volume(days);
    for (const [m, n] of Object.entries(v) as [Muscle, number][]) {
      const before = volume([fbA(), fbB()])[m] ?? 0;
      if (n > before) expect(n).toBeLessThanOrEqual(volumeBand('beginner', m).max);
    }
    expect(days.flatMap((d) => d.items).every((i) => i.sets <= 5)).toBe(true);
  });

  it('fixed (customised) days are unchanged but count toward volume', () => {
    const fit = fitWeek([fbA(), fbB(true)], 90, 'beginner');
    expect(fit.has('fb_b')).toBe(false);
    // Chest is already near its max with fb_b counted, so fb_a cannot add chest beyond it.
    const days = apply([fbA(), fbB(true)], fit);
    expect(volume(days).chest ?? 0).toBeLessThanOrEqual(
      Math.max(volumeBand('beginner', 'chest').max, volume([fbA(), fbB()]).chest ?? 0),
    );
  });

  it('a day that cannot fit keeps its minimum and stays over budget', () => {
    const heavy: FitDay = {
      dayId: 'heavy',
      times: 1,
      fixed: false,
      items: [
        it_('squat', 4, 180, 'compound', 'quads', ['glutes']),
        it_('dl', 3, 180, 'compound', 'hamstrings', ['glutes', 'back']),
        it_('bench', 4, 180, 'compound', 'chest', ['triceps']),
      ],
    };
    const [d] = apply([heavy], fitWeek([heavy], 45, 'beginner'));
    expect(sets(d!, 'squat')).toBe(4);
    expect(sessionSeconds(d!.items)).toBeGreaterThan(45 * 60);
  });
});
