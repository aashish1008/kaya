import { addDays, localDate as d, type LocalDate } from '../domain/localDate';
import { fixedClock, setClock } from '../lib/clock';
import { saveMeasurement, saveWeight, supplementEvents } from './repos/body';
import { quickAdd } from './repos/food';
import { getMeta, setMeta } from './repos/meta';
import { checkinHistory, currentSchedule, getProfile, targetsOn } from './repos/profile';
import { finishSession, startSession } from './repos/training';
import {
  currentStreak,
  dueCheckinOn,
  levelUpStatus,
  loadCheckin,
  moveUpLevel,
  saveCheckinDecision,
  weekHistory,
} from './repos/weekly';
import { loadWeek } from '../features/plan/weekData';
import { onboardTestUser, setupTestDb } from './testing';

const getDb = setupTestDb();
const START = d('2026-12-14');
const at = (iso: string) => setClock(fixedClock(iso, 'Asia/Kolkata'));

async function logDays(from: LocalDate, to: LocalDate, kcal = 2000) {
  const db = getDb();
  for (let x = from; x <= to; x = addDays(x, 1)) {
    await quickAdd(db, {
      date: x,
      meal: 'Lunch',
      name: 'Meal',
      kcal,
      protein_g: 0,
      carbs_g: 0,
      fat_g: 0,
      fibre_g: 0,
    });
  }
}

/** Finish the planned session on `date` (program day from the plan for that week). */
async function train(date: LocalDate) {
  const db = getDb();
  at(`${date}T18:00`);
  const week = await loadWeek(db, null, date);
  const day = week?.week.days.find((x) => x.date === date);
  if (!day?.dayId) throw new Error(`no session on ${date}`);
  const s = await startSession(db, { name: 'S', programDayId: day.dayId });
  await finishSession(db, s.id, { states: [] });
}

describe('week history and streak (§15)', () => {
  it('counts planned and done sessions and food-logged days per finished week', async () => {
    const db = getDb();
    await onboardTestUser(db);
    for (const x of ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'])
      await train(d(x));
    await logDays(START, d('2026-12-19'));
    at('2026-12-22T07:00');
    const weeks = await weekHistory(db, d('2026-12-22'));
    expect(weeks).toEqual([{ from: START, planned: 6, done: 5, daysLogged: 6 }]);
    // 5 of 6 sessions (≥ planned − 1) and 6 days logged: week 1 counts.
    expect((await currentStreak(db, d('2026-12-22'))).weeks).toBe(1);
  });

  it('the week in progress never counts', async () => {
    const db = getDb();
    await onboardTestUser(db);
    at('2026-12-18T07:00');
    expect(await weekHistory(db, d('2026-12-18'))).toEqual([]);
  });
});

describe('weekly check-in', () => {
  async function twoWeeks() {
    const db = getDb();
    await onboardTestUser(db);
    for (let x = START; x <= d('2026-12-27'); x = addDays(x, 1)) await saveWeight(db, x, 80);
    await logDays(START, d('2026-12-26'));
    at('2026-12-27T08:00');
  }

  it('is due on the first check-in day after two full weeks, and not again once saved', async () => {
    const db = getDb();
    await twoWeeks();
    expect(await dueCheckinOn(db, d('2026-12-27'))).toBe('2026-12-27');
    const s = await loadCheckin(db, d('2026-12-27'));
    expect(s?.reviewWeeks).toEqual([1, 2]);
    expect(s?.daysLogged).toBe(7);
    await saveCheckinDecision(db, s!, { accepted: false, events: [] });
    expect(await dueCheckinOn(db, d('2026-12-27'))).toBeNull();
    expect((await checkinHistory(db))[0]).toMatchObject({ week_start: '2026-12-21', accepted: 0 });
  });

  it('set up on Mon 28/12 with a start of 14/12: Sunday 27/12 is not a missed check-in', async () => {
    const db = getDb();
    await onboardTestUser(db);
    // As if setup was finished on 28/12: targets (and so check-ins) start that day.
    const t = (await db.targets.toArray())[0]!;
    await db.targets.put({ ...t, effective_from: d('2026-12-28') });
    expect(await dueCheckinOn(db, d('2026-12-28'))).toBeNull();
    expect(await dueCheckinOn(db, d('2027-01-03'))).toBe('2027-01-03');
  });

  it('Accept saves new targets from the next day; Keep current changes nothing', async () => {
    const db = getDb();
    await twoWeeks();
    const s = await loadCheckin(db, d('2026-12-27'));
    const before = await targetsOn(db, d('2026-12-28'));
    await saveCheckinDecision(db, { ...s!, kcal: 1850 }, { accepted: true, events: [] });
    expect(await targetsOn(db, d('2026-12-27'))).toEqual(before);
    expect(await targetsOn(db, d('2026-12-28'))).toMatchObject({
      kcal: 1850,
      effective_from: '2026-12-28',
    });
  });

  it('a late check-in applies from today, never back-dated', async () => {
    const db = getDb();
    await twoWeeks();
    at('2026-12-30T08:00');
    expect(await dueCheckinOn(db, d('2026-12-30'))).toBe('2026-12-27');
    const s = await loadCheckin(db, d('2026-12-27'));
    await saveCheckinDecision(db, { ...s!, kcal: 1850 }, { accepted: true, events: [] });
    expect(await targetsOn(db, d('2026-12-29'))).toMatchObject({ kcal: 2000 });
    expect(await targetsOn(db, d('2026-12-30'))).toMatchObject({ kcal: 1850 });
  });

  it('records creatine, illness or salty food on the check-in day', async () => {
    const db = getDb();
    await twoWeeks();
    const s = await loadCheckin(db, d('2026-12-27'));
    await saveCheckinDecision(db, s!, { accepted: false, events: ['creatine_start', 'illness'] });
    expect((await supplementEvents(db)).map((e) => [e.date, e.kind]).sort()).toEqual([
      ['2026-12-27', 'creatine_start'],
      ['2026-12-27', 'illness'],
    ]);
  });

  it('uses the waist measurements in the check-in', async () => {
    const db = getDb();
    await twoWeeks();
    await saveMeasurement(db, {
      date: d('2026-12-27'),
      waist_navel_cm: 91.5,
      neck_cm: 38,
      chest_cm: null,
      arm_cm: null,
      thigh_cm: null,
      hips_cm: null,
      notes: '',
    });
    const s = await loadCheckin(db, d('2026-12-27'));
    expect(s?.waistCm).toBe(91.5);
    expect(s?.waistChangeCm).toBe(-0.5);
  });
});

describe('fitness review fixes', () => {
  it('an optional day (Upper/Lower Saturday arms) is not counted as planned', async () => {
    const db = getDb();
    await onboardTestUser(db);
    at('2026-12-22T07:00');
    await moveUpLevel(db, d('2026-12-22'));
    at('2027-01-05T07:00');
    const last = (await weekHistory(db, d('2027-01-05'))).at(-1);
    expect(last).toMatchObject({ from: '2026-12-28', planned: 4, done: 0 });
  });

  it('a second move up before Monday does nothing (no skipping a level)', async () => {
    const db = getDb();
    await onboardTestUser(db);
    at('2026-12-22T07:00');
    await moveUpLevel(db, d('2026-12-22'));
    const status = await levelUpStatus(db, d('2026-12-22'));
    expect(status.next).toBeNull();
    expect(status.pendingFrom).toBe('2026-12-28');
    await moveUpLevel(db, d('2026-12-22'));
    expect(await getProfile(db)).toMatchObject({ level: 'intermediate' });
    expect((await db.schedule.toArray()).map((x) => x.program_id).sort()).toEqual([
      'beginner_alt',
      'intermediate_ul',
    ]);
  });

  it('saving the same check-in twice keeps one row', async () => {
    const db = getDb();
    await onboardTestUser(db);
    for (let x = START; x <= d('2026-12-27'); x = addDays(x, 1)) await saveWeight(db, x, 80);
    at('2026-12-27T08:00');
    const s = await loadCheckin(db, d('2026-12-27'));
    await saveCheckinDecision(db, s!, { accepted: false, events: [] });
    await saveCheckinDecision(db, s!, { accepted: false, events: [] });
    expect(await checkinHistory(db)).toHaveLength(1);
    expect((await checkinHistory(db))[0]?.trend_start).toBe(80);
  });
});

describe('level up (§14)', () => {
  it('lists the checks, and moving up switches program from next Monday', async () => {
    const db = getDb();
    await onboardTestUser(db);
    at('2026-12-22T07:00');
    await setMeta(db, 'form_checked', true);
    const gate = await levelUpStatus(db, d('2026-12-22'));
    expect(gate.next).toBe('intermediate');
    expect(gate.eligible).toBe(false);
    expect(gate.checks.find((c) => c.id === 'form')?.met).toBe(true);

    await moveUpLevel(db, d('2026-12-22'));
    expect(await getProfile(db)).toMatchObject({
      level: 'intermediate',
      level_started_on: '2026-12-28',
    });
    // This week stays on the beginner plan; the new one starts Monday.
    expect((await currentSchedule(db))?.program_id).toBe('beginner_alt');
    at('2026-12-28T07:00');
    expect(await currentSchedule(db)).toMatchObject({
      program_id: 'intermediate_ul',
      start_date: '2026-12-28',
    });
    expect(await getMeta(db, 'form_checked')).toBeUndefined();
  });
});
