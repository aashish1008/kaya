import { fixedClock, setClock } from '../lib/clock';
import {
  RESUME_WINDOW_MS,
  deleteSet,
  discardSession,
  findInProgress,
  finishSession,
  getExerciseState,
  saveSet,
  setsForSession,
  startSession,
  workSetHistory,
  type SetInput,
} from './repos/training';
import { setupTestDb } from './testing';

const getDb = setupTestDb();

const set = (sessionId: string, i: number, extra: Partial<SetInput> = {}): SetInput => ({
  session_id: sessionId,
  exercise_id: 'machine_chest_press',
  set_idx: i,
  is_warmup: 0,
  weight_kg: 40,
  reps: 10,
  seconds: null,
  rir: 2,
  completed: 1,
  ...extra,
});

describe('workout logging (RELIABILITY §2)', () => {
  it('every set is written the moment it is tapped', async () => {
    const db = getDb();
    const s = await startSession(db, { name: 'Chest + Triceps', programDayId: 'split_chest_tri' });
    const first = await saveSet(db, set(s.id, 0));
    expect(await db.set_log.get(first.id)).toMatchObject({ reps: 10, completed: 1 });
    const edited = await saveSet(db, { ...set(s.id, 0, { reps: 11 }), id: first.id });
    expect(edited.completed_at).toBe(first.completed_at);
    expect(await setsForSession(db, s.id)).toHaveLength(1);
  });

  it('rejects impossible sets', async () => {
    const db = getDb();
    const s = await startSession(db, { name: 'X', programDayId: null });
    await expect(saveSet(db, set(s.id, 0, { reps: 101 }))).rejects.toThrow('reps');
    await expect(saveSet(db, set(s.id, 0, { weight_kg: 501 }))).rejects.toThrow('weight_kg');
    // Warm-ups (50+) and starting-weight tries (100+) are valid set numbers.
    await expect(saveSet(db, set(s.id, 51, { is_warmup: 1 }))).resolves.toBeTruthy();
    await expect(saveSet(db, set(s.id, 102, { is_warmup: 1 }))).resolves.toBeTruthy();
    await expect(saveSet(db, set(s.id, 150))).rejects.toThrow('set_idx');
  });

  it('an unfinished workout from the last 12 h is offered for resume with its sets', async () => {
    const db = getDb();
    const s = await startSession(db, { name: 'Chest + Triceps', programDayId: 'split_chest_tri' });
    await saveSet(db, set(s.id, 0));
    await saveSet(db, set(s.id, 1));
    // App killed and reopened 2 h later.
    setClock(fixedClock('2026-12-21T09:00', 'Asia/Kolkata'));
    const open = await findInProgress(db);
    expect(open?.kind).toBe('resume');
    expect(open?.sets).toHaveLength(2);
  });

  it('older than 12 h → finish or discard', async () => {
    const db = getDb();
    const s = await startSession(db, { name: 'X', programDayId: null });
    expect((await findInProgress(db, s.started_at + RESUME_WINDOW_MS + 1))?.kind).toBe('stale');
    await discardSession(db, s.id);
    expect(await findInProgress(db)).toBeNull();
  });

  it('a workout started before midnight stays dated to its start day', async () => {
    const db = getDb();
    setClock(fixedClock('2026-12-21T23:50', 'Asia/Kolkata'));
    const s = await startSession(db, { name: 'Late', programDayId: null });
    setClock(fixedClock('2026-12-22T00:30', 'Asia/Kolkata'));
    const done = await finishSession(db, s.id, { states: [] });
    expect(done.date).toBe('2026-12-21');
    expect(done.tz).toBe('Asia/Kolkata');
  });

  it('finishing saves the session and progression together, or not at all', async () => {
    const db = getDb();
    const s = await startSession(db, { name: 'X', programDayId: null });
    const state = {
      exercise_id: 'machine_chest_press',
      current_weight_kg: 42.5,
      current_rep_target: 10,
      consecutive_stalls: 0,
      consecutive_misses: 0,
      mode: 'linear' as const,
    };
    await expect(
      finishSession(db, s.id, { states: [{ ...state, current_weight_kg: 999 }] }),
    ).rejects.toThrow();
    expect((await db.workout_session.get(s.id))?.ended_at).toBeNull();

    await finishSession(db, s.id, { notes: 'Good', states: [state] });
    expect((await db.workout_session.get(s.id))?.ended_at).not.toBeNull();
    expect((await getExerciseState(db, 'machine_chest_press'))?.current_weight_kg).toBe(42.5);
    expect(await findInProgress(db)).toBeNull();
  });

  it('history excludes warm-ups, unfinished and deleted sets', async () => {
    const db = getDb();
    const s = await startSession(db, { name: 'X', programDayId: null });
    await saveSet(db, set(s.id, 0, { is_warmup: 1, weight_kg: 20 }));
    const a = await saveSet(db, set(s.id, 1));
    await saveSet(db, set(s.id, 2, { completed: 0 }));
    const c = await saveSet(db, set(s.id, 3));
    await deleteSet(db, c.id);
    expect((await workSetHistory(db, 'machine_chest_press')).map((r) => r.id)).toEqual([a.id]);
  });
});
