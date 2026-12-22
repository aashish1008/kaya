import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUp, ChevronLeft } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router';
import { useDb } from '../../db/DbContext';
import { logDiagnostic } from '../../db/repos/meta';
import {
  alwaysUse,
  getRestTimer,
  getUnits,
  saveLightest,
  setRestTimer,
  setUnits,
} from '../../db/repos/plan';
import { findInProgress, saveSet } from '../../db/repos/training';
import { SET_IDX, type SetLog } from '../../db/schema';
import { warmupSets } from '../../domain/progression';
import { nowMs } from '../../lib/clock';
import { unlockAudio, useWakeLock } from '../../lib/device';
import { formatElapsed, startRest, type RestTimer } from '../../lib/restTimer';
import { isLoaded, isTimed } from '../../lib/training';
import { musclesLine, restWords, rirWords, setsReps } from '../plan/labels';
import { RestTimerCard } from './RestTimerCard';
import { SetRow, type SetRowValue } from './SetRow';
import { StartingWeightCard } from './StartingWeightCard';
import { SwapSheet } from './SwapSheet';
import { swapOptions } from './swapOptions';
import { loadWorkout, updateSessionState, type WorkoutItem } from './sessionData';
import '../../components/screen.css';
import './workout.css';

const WARMUP_BASE = SET_IDX.warmup;
const TRY_BASE = SET_IDX.startingTry;
const kg = (n: number) => `${Number(n.toFixed(2))} kg`;

function lastTimeText(item: WorkoutItem, i: number): string {
  const s = item.lastSets[i];
  if (!s) return '—';
  if (isTimed(item.exercise)) return `${s.seconds ?? s.reps ?? 0} s`;
  if (item.exercise.equipment === 'bodyweight') return `× ${s.reps ?? 0}`;
  return `${Number(s.weight_kg.toFixed(2))} kg × ${s.reps ?? 0}`;
}

/** The workout session (mockup Workout): one exercise at a time, every tap saved straight away. */
export function WorkoutScreen() {
  const db = useDb();
  const navigate = useNavigate();
  // One query: the open session and its data together. Two chained queries briefly return the
  // previous (null) result when the session id changes, which bounced Start workout to /plan.
  const data = useLiveQuery(
    async () => {
      const open = await findInProgress(db);
      return open ? await loadWorkout(db, open.session.id) : null;
    },
    [db],
    'loading' as const,
  );
  const sessionId = data && data !== 'loading' ? data.session.id : null;
  const timer = useLiveQuery(async () => (await getRestTimer(db)) ?? null, [db]);
  const units = useLiveQuery(() => getUnits(db), [db]);
  const [index, setIndex] = useState<number | null>(null);
  const [swapOpen, setSwapOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [now, setNow] = useState(() => nowMs());

  useWakeLock(Boolean(sessionId));
  useEffect(() => {
    const id = setInterval(() => setNow(nowMs()), 1000);
    return () => clearInterval(id);
  }, []);

  const items = useMemo(() => (data && data !== 'loading' ? data.items : []), [data]);
  // Start on the first exercise that still has sets to do.
  const firstOpen = items.findIndex(
    (it) => it.sets.filter((s) => s.is_warmup === 0 && s.completed).length < it.prescription.sets,
  );
  const current = index ?? (firstOpen === -1 ? Math.max(0, items.length - 1) : firstOpen);
  const item = items[current];

  if (data === 'loading') return null;
  if (!data) return <Navigate to="/plan" replace />;
  const session = data.session;

  const fail = (e: unknown) => {
    setSaveError('That was not saved. Check the numbers and try again.');
    void logDiagnostic(db, e, { screen: 'workout' });
  };

  const saveRow = async (
    it: WorkoutItem,
    setIdx: number,
    warmup: boolean,
    v: SetRowValue,
    existing?: SetLog,
  ) => {
    const timed = isTimed(it.exercise);
    try {
      await saveSet(db, {
        ...(existing ? { id: existing.id } : {}),
        session_id: session.id,
        exercise_id: it.exercise.id,
        set_idx: setIdx,
        is_warmup: warmup ? 1 : 0,
        weight_kg: v.weightKg,
        reps: timed ? null : v.reps,
        seconds: timed ? v.reps : null,
        rir: existing?.rir ?? null,
        completed: v.done ? 1 : 0,
      });
      setSaveError(null);
      if (v.done && !existing?.completed && !warmup) {
        unlockAudio();
        await setRestTimer(
          db,
          startRest(session.id, it.exercise.id, it.programExercise.rest_sec, nowMs()),
        );
      }
    } catch (e) {
      fail(e);
    }
  };

  const setTimer = (t: RestTimer | null) => void setRestTimer(db, t).catch(fail);

  if (!item) {
    return (
      <div className="sub">
        <main className="sub__body">
          <p className="empty">This workout has no exercises.</p>
          <button
            type="button"
            className="btn-lg btn-lg--primary"
            onClick={() => navigate('/workout/summary')}
          >
            Finish
          </button>
        </main>
      </div>
    );
  }

  const timed = isTimed(item.exercise);
  const loaded = isLoaded(item.exercise);
  const work = item.sets.filter((s) => s.is_warmup === 0 && s.set_idx < WARMUP_BASE);
  const warmups = item.sets.filter(
    (s) => s.is_warmup === 1 && s.set_idx >= WARMUP_BASE && s.set_idx < TRY_BASE,
  );
  const weight = item.weightKg ?? 0;
  const firstCompound = items.findIndex(
    (it) => it.exercise.mechanic === 'compound' && isLoaded(it.exercise),
  );
  const canWarmUp =
    current === firstCompound &&
    loaded &&
    item.weightKg != null &&
    warmups.length === 0 &&
    work.length === 0;
  const easier = item.exercise.easier_id
    ? data.exercisesById.get(item.exercise.easier_id)
    : undefined;
  const harder = item.exercise.harder_id
    ? data.exercisesById.get(item.exercise.harder_id)
    : undefined;
  const p = item.prescription;
  const unit = units?.weight ?? 'kg';

  return (
    <div className="wk">
      <header className="wk__top">
        <button
          type="button"
          className="back-btn"
          aria-label="Back to plan (the workout stays open)"
          onClick={() => navigate('/plan')}
        >
          <ChevronLeft size={22} aria-hidden="true" />
        </button>
        <div className="wk__center">
          <p className="wk__crumb">
            {session.name} · {current + 1} of {items.length}
          </p>
          <p
            className="wk__clock"
            aria-label={`Elapsed ${formatElapsed(now - session.started_at)}`}
          >
            {formatElapsed(now - session.started_at)}
          </p>
        </div>
        <button
          type="button"
          className="btn-sm btn-sm--accent"
          onClick={() => navigate('/workout/summary')}
        >
          Finish
        </button>
      </header>

      <main className="wk__body">
        <div className="wk__heading">
          <span className="wk__muscles">{musclesLine(item.exercise)}</span>
          <h1 className="wk__title">{item.exercise.name}</h1>
          <p className="wk__rx">
            {timed
              ? `${p.sets} sets × ${p.repMin}–${p.repMax} s · ${restWords(item.programExercise.rest_sec)}`
              : `${p.sets} sets × ${p.repMin}–${p.repMax} reps · ${rirWords(item.rir)} · ${restWords(item.programExercise.rest_sec)}`}
          </p>
        </div>

        {easier || harder ? (
          <div className="chip-row">
            {easier ? (
              <button type="button" className="pill" onClick={() => setSwapOpen(true)}>
                Easier: {easier.name}
              </button>
            ) : null}
            {harder ? (
              <button type="button" className="pill" onClick={() => setSwapOpen(true)}>
                Harder: {harder.name}
              </button>
            ) : null}
          </div>
        ) : (
          <div className="chip-row">
            <button type="button" className="pill" onClick={() => setSwapOpen(true)}>
              Swap exercise
            </button>
          </div>
        )}

        {item.needsStartingWeight ? (
          <StartingWeightCard
            item={item}
            onLightest={(v) => void saveLightest(db, item.exercise.id, v).catch(fail)}
            onTry={(w, reps) =>
              void saveRow(
                item,
                TRY_BASE + item.sets.filter((s) => s.set_idx >= TRY_BASE).length,
                true,
                {
                  weightKg: w,
                  reps,
                  done: true,
                },
              )
            }
            onUse={(w) =>
              void updateSessionState(db, session.id, (s) => ({
                ...s,
                weights: { ...s.weights, [item.exercise.id]: w },
              })).catch(fail)
            }
          />
        ) : (
          <section className="sets" aria-label="Sets">
            <div className="sets__head" aria-hidden="true">
              <span>Set</span>
              <span>Last time</span>
              {loaded ? (
                <button
                  type="button"
                  className="sets__unit"
                  onClick={() =>
                    units && void setUnits(db, { ...units, weight: unit === 'kg' ? 'lb' : 'kg' })
                  }
                  aria-label={`Weight in ${unit}. Switch to ${unit === 'kg' ? 'pounds' : 'kilograms'}`}
                >
                  {unit}
                </button>
              ) : (
                <span>{timed ? '' : ''}</span>
              )}
              <span>{timed ? 'Secs' : 'Reps'}</span>
              <span style={{ textAlign: 'center' }}>Done</span>
            </div>
            {warmups.map((w, i) => (
              <SetRow
                key={w.id}
                label={`W${i + 1}`}
                lastTime="warm-up"
                unit={unit}
                value={{ weightKg: w.weight_kg, reps: w.reps, done: w.completed === 1 }}
                onChange={(v) => void saveRow(item, w.set_idx, true, v, w)}
              />
            ))}
            {Array.from({ length: p.sets }, (_, i) => {
              const existing = work.find((s) => s.set_idx === i);
              const value: SetRowValue = existing
                ? {
                    weightKg: existing.weight_kg,
                    reps: timed ? existing.seconds : existing.reps,
                    done: existing.completed === 1,
                  }
                : { weightKg: weight, reps: timed ? p.repMin : item.reps, done: false };
              return (
                <SetRow
                  key={`${item.exercise.id}-${i}`}
                  label={String(i + 1)}
                  lastTime={lastTimeText(item, i)}
                  value={value}
                  timed={timed}
                  noWeight={!loaded}
                  unit={unit}
                  onChange={(v) => void saveRow(item, i, false, v, existing)}
                />
              );
            })}
          </section>
        )}

        {canWarmUp ? (
          <button
            type="button"
            className="btn-sm"
            onClick={() =>
              warmupSets(weight, item.incrementKg || 2.5).forEach(
                (w, i) =>
                  void saveRow(item, WARMUP_BASE + i, true, {
                    weightKg: w.weightKg,
                    reps: w.reps,
                    done: false,
                  }),
              )
            }
          >
            Add warm-up sets
          </button>
        ) : null}

        {!item.needsStartingWeight ? (
          <div className="hint wk__hint">
            <ArrowUp size={18} aria-hidden="true" />
            <p>{item.hint}</p>
          </div>
        ) : null}

        {saveError ? (
          <p className="field__error" role="alert">
            {saveError}
          </p>
        ) : null}

        <RestTimerCard
          timer={timer && timer.sessionId === session.id ? timer : undefined}
          defaultSec={item.programExercise.rest_sec}
          onChange={setTimer}
        />

        <section className="wk__next" aria-label="Exercises">
          <span className="wk__next-label">
            {current < items.length - 1 ? 'Up next' : 'All exercises'}
          </span>
          {items.map((it, i) =>
            i > current || current === items.length - 1 ? (
              <button
                key={it.programExercise.id}
                type="button"
                className="wk__next-row"
                onClick={() => setIndex(i)}
              >
                <span>{it.exercise.name}</span>
                <span className="tone-muted">{setsReps(it.programExercise)}</span>
              </button>
            ) : null,
          )}
        </section>

        <div className="bottom-actions__row">
          <button
            type="button"
            className="btn-lg btn-lg--secondary"
            disabled={current === 0}
            onClick={() => setIndex(current - 1)}
          >
            Previous
          </button>
          {current < items.length - 1 ? (
            <button
              type="button"
              className="btn-lg btn-lg--secondary"
              onClick={() => setIndex(current + 1)}
            >
              Next exercise
            </button>
          ) : (
            <button
              type="button"
              className="btn-lg btn-lg--primary"
              onClick={() => navigate('/workout/summary')}
            >
              Finish workout
            </button>
          )}
        </div>
      </main>

      {swapOpen ? (
        <SwapSheet
          current={item.exercise}
          options={swapOptions(item.exercise, [...data.exercisesById.values()])}
          onCancel={() => setSwapOpen(false)}
          onSwap={(exerciseId, always) => {
            setSwapOpen(false);
            void (async () => {
              await updateSessionState(db, session.id, (s) => ({
                ...s,
                swaps: { ...s.swaps, [item.programExercise.id]: exerciseId },
              }));
              if (always) await alwaysUse(db, item.programExercise.id, exerciseId);
            })().catch(fail);
          }}
        />
      ) : null}
      <p className="visually-hidden" aria-live="polite">
        {item.needsStartingWeight ? '' : `${item.exercise.name}, ${kg(weight)}`}
      </p>
    </div>
  );
}
