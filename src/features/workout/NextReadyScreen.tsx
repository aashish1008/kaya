import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router';
import { ListCard, ListRow, SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { lastSessionSets } from '../../db/repos/plan';
import { getProfile } from '../../db/repos/profile';
import { formatDisplayDate } from '../../domain/localDate';
import { today } from '../../lib/clock';
import { isAssisted, planExercise } from '../../lib/training';
import { muscleLabel, weightText } from '../plan/labels';
import { loadWeek, nextSession, weekVolume } from '../plan/weekData';
import '../../components/screen.css';

const n = (x: number) => String(Number(x.toFixed(1)));

/** Next session ready (mockup NextReady): tomorrow's weights pre-filled, this week's sets. */
export function NextReadyScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { sessionId } = useParams();
  const data = useLiveQuery(async () => {
    const session = sessionId ? await db.workout_session.get(sessionId) : undefined;
    const profile = await getProfile(db);
    if (!session || !profile) return null;
    const t = today();
    const next = await nextSession(db, session.date, t);
    const rows = next
      ? await Promise.all(
          next.plan.items.map(async ({ pe, exercise }) => {
            const [state, last] = await Promise.all([
              db.exercise_state.get(exercise.id),
              lastSessionSets(db, exercise.id),
            ]);
            const planned = planExercise({
              programExercise: pe,
              exercise,
              profile,
              state,
              setting: undefined,
              lastSets: last,
            });
            const lastKg = last[0]?.weight_kg;
            const now = planned.weightKg;
            const heavier =
              lastKg != null && now != null && (isAssisted(exercise) ? now < lastKg : now > lastKg);
            return {
              pe,
              exercise,
              lastKg,
              now,
              heavier,
              hint: planned.hint,
              first: planned.needsStartingWeight,
            };
          }),
        )
      : [];
    const week = await loadWeek(db, null, session.date);
    const volume = week ? (await weekVolume(db, week)).slice(0, 4) : [];
    return { session, next, rows, volume };
  }, [db, sessionId]);

  if (data === undefined) return null;
  if (data === null) {
    return (
      <SubScreen
        title="Workout saved"
        backTo="/plan"
        actions={
          <button
            type="button"
            className="btn-lg btn-lg--primary"
            onClick={() => navigate('/', { replace: true })}
          >
            Done
          </button>
        }
      >
        <p className="empty">Your workout is saved. Open the Plan tab to see what&apos;s next.</p>
      </SubScreen>
    );
  }
  const { next, rows, volume } = data;

  return (
    <SubScreen
      eyebrow={next ? `Saved · next up ${formatDisplayDate(next.date)}` : 'Saved'}
      title={next ? next.plan.day.name : 'Workout saved'}
      backTo="/"
      backLabel="Back to Today"
      actions={
        <div className="bottom-actions__row">
          <button
            type="button"
            className="btn-lg btn-lg--primary"
            onClick={() => navigate('/', { replace: true })}
          >
            Done
          </button>
        </div>
      }
    >
      {next ? (
        <>
          <p className="hint">
            {rows.some((r) => r.lastKg != null)
              ? 'Weights below are pre-filled from your last sessions. Heavier = go up today; Same = same weight, beat your reps.'
              : 'First time for these exercises: each one starts with "Find your starting weight".'}
          </p>
          <ListCard label="Next session">
            {rows.map((r) => {
              const assisted = isAssisted(r.exercise);
              const changed = r.heavier && r.lastKg != null && r.now != null;
              return (
                <ListRow
                  key={r.pe.id}
                  title={r.exercise.name}
                  sub={
                    r.first
                      ? 'First time: find your starting weight'
                      : changed
                        ? assisted
                          ? 'Less help: you hit your reps on every set'
                          : 'Heavier: you hit your reps on every set'
                        : r.lastKg != null
                          ? `Same: ${r.hint}`
                          : r.hint
                  }
                  value={
                    changed
                      ? `${n(r.lastKg ?? 0)} → ${n(r.now ?? 0)} kg${assisted ? ' help' : ''}`
                      : r.first
                        ? '—'
                        : weightText(r.exercise, r.now)
                  }
                  tone={changed ? 'good' : 'muted'}
                />
              );
            })}
          </ListCard>
        </>
      ) : (
        <p className="hint">That was the last session planned for now. Rest up.</p>
      )}
      {volume.length ? (
        <ListCard title="This week so far">
          {volume.map((v) => (
            <ListRow
              key={v.muscle}
              title={muscleLabel(v.muscle)}
              sub={`plan ≈ ${n(v.planned)} sets`}
              value={`${n(v.done)} of ${n(v.planned)}`}
            />
          ))}
        </ListCard>
      ) : null}
    </SubScreen>
  );
}
