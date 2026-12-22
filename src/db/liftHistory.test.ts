import { fixedClock, setClock } from '../lib/clock';
import {
  deleteSet,
  finishSession,
  liftHistory,
  saveSet,
  startSession,
  type SetInput,
} from './repos/training';
import { setupTestDb } from './testing';

const getDb = setupTestDb();
const set = (
  sessionId: string,
  exercise: string,
  i: number,
  extra: Partial<SetInput> = {},
): SetInput => ({
  session_id: sessionId,
  exercise_id: exercise,
  set_idx: i,
  is_warmup: 0,
  weight_kg: 40,
  reps: 10,
  seconds: null,
  rir: 2,
  completed: 1,
  ...extra,
});

describe('lift history (Progress → Strength)', () => {
  it('collects completed work sets of finished workouts, by lift, with the workout date', async () => {
    const db = getDb();
    setClock(fixedClock('2026-12-14T07:00', 'Asia/Kolkata'));
    const a = await startSession(db, { name: 'A', programDayId: null });
    await saveSet(db, set(a.id, 'bb_bench_press', 0, { weight_kg: 40 }));
    await saveSet(db, set(a.id, 'bb_bench_press', 1, { is_warmup: 1, weight_kg: 20 }));
    await saveSet(db, set(a.id, 'leg_press', 0, { completed: 0 }));
    await saveSet(db, set(a.id, 'plank', 0, { reps: null, seconds: 30 })); // timed: no reps
    const gone = await saveSet(db, set(a.id, 'bb_bench_press', 2, { weight_kg: 90 }));
    await deleteSet(db, gone.id); // deleted sets never count
    await finishSession(db, a.id, { states: [] });
    setClock(fixedClock('2026-12-17T07:00', 'Asia/Kolkata'));
    const b = await startSession(db, { name: 'B', programDayId: null });
    await saveSet(db, set(b.id, 'bb_bench_press', 0, { weight_kg: 42.5, reps: 8 }));
    await finishSession(db, b.id, { states: [] });
    setClock(fixedClock('2026-12-18T07:00', 'Asia/Kolkata'));
    const open = await startSession(db, { name: 'open', programDayId: null });
    await saveSet(db, set(open.id, 'bb_bench_press', 0, { weight_kg: 100 }));

    const history = await liftHistory(db);
    expect(history).toEqual([
      {
        exerciseId: 'bb_bench_press',
        sessions: 2,
        sets: [
          { date: '2026-12-14', weightKg: 40, reps: 10 },
          { date: '2026-12-17', weightKg: 42.5, reps: 8 },
        ],
      },
    ]);
  });
});
