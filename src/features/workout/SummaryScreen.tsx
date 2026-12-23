import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Navigate, useNavigate } from 'react-router';
import { ListCard, ListRow, SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { logDiagnostic } from '../../db/repos/meta';
import { discardSession, findInProgress, finishSession } from '../../db/repos/training';
import type { WorkoutSession } from '../../db/schema';
import { formatDisplayDate } from '../../domain/localDate';
import { nowMs } from '../../lib/clock';
import { finishExercise, isTimed, sessionTotals } from '../../lib/training';
import { historyFor, loadWorkout } from './sessionData';
import '../../components/screen.css';

const kg = (n: number) => `${Number(n.toFixed(2))} kg`;
const FEELS: { value: NonNullable<WorkoutSession['feel']>; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'right', label: 'Just right' },
  { value: 'hard', label: 'Very hard' },
];

/** Workout complete (mockup Summary): totals, PRs, sets per exercise, how it felt, Save. */
export function SummaryScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const [feel, setFeel] = useState<WorkoutSession['feel']>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = useLiveQuery(async () => {
    const open = await findInProgress(db);
    if (!open) return null;
    const workout = await loadWorkout(db, open.session.id);
    if (!workout) return null;
    const results = await Promise.all(
      workout.items.map(async (it) =>
        finishExercise({
          planned: it,
          sets: it.sets,
          history: await historyFor(db, it.exercise.id, open.session.id),
        }),
      ),
    );
    return { workout, results };
  }, [db]);

  if (data === undefined) return null;
  // While saving, the session closes and this query turns null: don't race the navigation to
  // "Next session ready" with a redirect to the plan.
  if (data === null) return saving ? null : <Navigate to="/plan" replace />;

  const { workout, results } = data;
  const session = workout.session;
  const allSets = workout.items.flatMap((it) => it.sets);
  const totals = sessionTotals(allSets, session.started_at, nowMs());
  const prs = results.flatMap((r, i) =>
    r.prs
      .filter((p) => p.kind === 'e1rm')
      .map((p) => ({ name: workout.items[i]?.exercise.name ?? '', ...p })),
  );
  const done = results.filter((r) => r.workSets.length > 0);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await finishSession(db, session.id, {
        feel,
        states: results
          .map((r) => r.nextState)
          .filter((s): s is NonNullable<typeof s> => s != null),
      });
      navigate(`/workout/next/${session.id}`, { replace: true });
    } catch (e) {
      await logDiagnostic(db, e, { screen: 'summary' });
      setError('Could not save. Please try again.');
      setSaving(false);
    }
  };

  return (
    <SubScreen
      eyebrow={`${formatDisplayDate(session.date)} · ${session.name}`}
      title="Workout complete"
      backTo="/workout"
      backLabel="Back to workout"
      actions={
        <div className="bottom-actions__row">
          {done.length === 0 ? (
            <button
              type="button"
              className="btn-lg btn-lg--secondary"
              onClick={() =>
                void discardSession(db, session.id).then(() => navigate('/plan', { replace: true }))
              }
            >
              Discard workout
            </button>
          ) : null}
          <button
            type="button"
            className="btn-lg btn-lg--primary"
            disabled={saving || done.length === 0}
            aria-busy={saving || undefined}
            onClick={() => void save()}
          >
            {saving ? 'Saving…' : 'Save workout'}
          </button>
        </div>
      }
    >
      <div className="grid3">
        <div className="stat-tile">
          <span className="stat-tile__label">Time</span>
          <span className="stat-tile__value">{totals.minutes} min</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile__label">Sets</span>
          <span className="stat-tile__value">{totals.sets}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile__label">Volume</span>
          <span className="stat-tile__value">{totals.volumeKg.toLocaleString('en-GB')}</span>
          <span className="stat-tile__label">kg lifted</span>
        </div>
      </div>

      {prs.length ? (
        <ListCard title="New personal best" accent>
          {prs.map((p) => (
            <ListRow
              key={p.name}
              title={p.name}
              sub={`${kg(p.weightKg)} × ${p.reps} · est. max ${kg(p.e1rm ?? 0)}`}
              value="PR"
              tone="accent"
            />
          ))}
        </ListCard>
      ) : null}

      {done.length ? (
        <ListCard label="Exercises">
          {done.map((r) => {
            const it = workout.items.find((x) => x.exercise.id === r.exerciseId);
            if (!it) return null;
            const reps = r.workSets
              .map((s) => (isTimed(it.exercise) ? `${s.seconds ?? 0} s` : String(s.reps ?? 0)))
              .join(', ');
            const weight = r.workSets[0]?.weight_kg ?? 0;
            return (
              <ListRow
                key={r.exerciseId}
                title={it.exercise.name}
                sub={`${r.workSets.length} ${r.workSets.length === 1 ? 'set' : 'sets'}`}
                value={weight > 0 ? `${kg(weight)} × ${reps}` : `× ${reps}`}
              />
            );
          })}
        </ListCard>
      ) : (
        <p className="hint">
          No sets are ticked yet. Go back to log them, or discard this workout.
        </p>
      )}

      <div className="field">
        <span className="field__label" id="feel-label">
          How did it feel?
        </span>
        <div className="chip-row" role="radiogroup" aria-labelledby="feel-label">
          {FEELS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="radio"
              aria-checked={feel === f.value}
              className="chip"
              onClick={() => setFeel(feel === f.value ? null : f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <p className="field__error" role="alert">
          {error}
        </p>
      ) : null}
    </SubScreen>
  );
}
