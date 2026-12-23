import { lazy, Suspense } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { ListCard, ListRow, SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { alive } from '../../db/repos/base';
import { formatDisplayDate, formatShortDate, type LocalDate } from '../../domain/localDate';
import { e1rmEpley } from '../../domain/progression';
import { e1rmHistory, isAssisted, isLoaded } from '../../lib/training';
import { equipmentLabel, muscleLabel } from './labels';
import { ExerciseAnimation } from '../exercise/ExerciseAnimation';
import type { Muscle } from '../../domain/volume';

// three.js and the 3D man load only when an exercise is opened (and are precached for offline).
const ExerciseView3D = lazy(() => import('../exercise/3d/ExerciseView3D'));
import { HowTo } from '../exercise/HowTo';
import '../../components/screen.css';
import './plan.css';

const kg = (n: number) => `${Number(n.toFixed(1))} kg`;

/** Hand-rolled line chart of the best estimated 1RM per session. */
function E1rmChart({ points }: { points: { date: string; e1rm: number }[] }) {
  if (points.length < 2) return null;
  const W = 300;
  const H = 100;
  const pad = 8;
  const values = points.map((p) => p.e1rm);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const xy = points.map((p, i) => [
    pad + (i * (W - 2 * pad)) / (points.length - 1),
    H - pad - ((p.e1rm - min) / span) * (H - 2 * pad),
  ]);
  const first = xy[0] ?? [0, 0];
  const last = xy[xy.length - 1] ?? first;
  return (
    <svg
      className="chart"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Estimated max from ${kg(values[0] ?? 0)} to ${kg(values[values.length - 1] ?? 0)} over ${points.length} sessions`}
    >
      <polyline
        points={xy.map((p) => p.join(',')).join(' ')}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={first[0]} cy={first[1]} r="4" fill="var(--accent)" />
      <circle cx={last[0]} cy={last[1]} r="4" fill="var(--accent)" />
    </svg>
  );
}

/** Exercise detail (mockup ExerciseDetail): tags, how-to, estimated max, history. */
export function ExerciseDetailScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { id } = useParams();
  const [search] = useSearchParams();
  const pe = search.get('pe');
  const data = useLiveQuery(async () => {
    const ex = id ? await db.exercise.get(id) : undefined;
    if (!ex) return null;
    const sets = (
      await db.set_log
        .where('[exercise_id+completed_at]')
        .between([ex.id, 0], [ex.id, Number.MAX_SAFE_INTEGER])
        .toArray()
    ).filter((s) => alive(s) && s.completed === 1 && s.is_warmup === 0);
    const sessions = new Map(
      (await db.workout_session.bulkGet([...new Set(sets.map((s) => s.session_id))]))
        .filter((s): s is NonNullable<typeof s> => s != null && s.ended_at != null)
        .map((s) => [s.id, s]),
    );
    const done = sets.filter((s) => sessions.has(s.session_id));
    return { ex, done, sessions };
  }, [db, id]);

  if (data === undefined) return null;
  if (data === null) {
    return (
      <SubScreen title="Exercise not found" backTo="/plan">
        <p className="empty">This exercise is not in the library.</p>
      </SubScreen>
    );
  }
  const { ex, done, sessions } = data;
  const showMax = isLoaded(ex) && !isAssisted(ex);
  const history = showMax ? e1rmHistory(done, (sid) => sessions.get(sid)?.date) : [];
  const best = done.reduce<{ w: number; r: number; e: number } | null>((b, s) => {
    const e = s.reps != null ? e1rmEpley(s.weight_kg, s.reps) : null;
    return e != null && (b == null || e > b.e) ? { w: s.weight_kg, r: s.reps ?? 0, e } : b;
  }, null);
  const bySession = [...sessions.values()]
    .sort((a, b) => b.started_at - a.started_at)
    .slice(0, 5)
    .map((s) => {
      const rows = done.filter((x) => x.session_id === s.id).sort((a, b) => a.set_idx - b.set_idx);
      const w = rows[0]?.weight_kg ?? 0;
      const reps = rows
        .map((r) => (ex.load === 'time' ? `${r.seconds ?? 0} s` : String(r.reps ?? 0)))
        .join(', ');
      return { s, text: w > 0 ? `${Number(w.toFixed(2))} kg × ${reps}` : `× ${reps}` };
    });
  const first = [...sessions.values()].sort((a, b) => a.started_at - b.started_at)[0];
  const cues = ex.cues ? ex.cues.split('\n').filter(Boolean) : [];
  const eyebrow = [ex.primary_muscle, ...ex.secondary_muscles].map(muscleLabel).join(' · ');

  return (
    <SubScreen
      eyebrow={eyebrow}
      title={ex.name}
      actions={
        <div className="bottom-actions__row">
          {pe ? (
            <button
              type="button"
              className="btn-lg btn-lg--secondary"
              onClick={() => navigate(`/exercise/${ex.id}/replace?pe=${encodeURIComponent(pe)}`)}
            >
              Replace
            </button>
          ) : null}
          <button type="button" className="btn-lg btn-lg--primary" onClick={() => navigate(-1)}>
            Done
          </button>
        </div>
      }
    >
      <div className="tags">
        <span className="tag">{equipmentLabel(ex.equipment)}</span>
        <span className="tag">{ex.mechanic === 'compound' ? 'Compound' : 'Isolation'}</span>
        {ex.load === 'assisted' ? <span className="tag">More weight = more help</span> : null}
        {ex.load === 'time' ? <span className="tag">Hold for time</span> : null}
      </div>

      <Suspense fallback={<ExerciseAnimation exerciseId={ex.id} name={ex.name} />}>
        <ExerciseView3D
          exerciseId={ex.id}
          name={ex.name}
          primary={[ex.primary_muscle as Muscle]}
          secondary={ex.secondary_muscles as Muscle[]}
        />
      </Suspense>

      {ex.howto ? (
        <HowTo howto={ex.howto} />
      ) : cues.length ? (
        <section className="list-card" aria-labelledby="howto-title">
          <span id="howto-title" className="list-card__title">
            How to
          </span>
          <ol className="howto">
            {cues.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ol>
        </section>
      ) : null}

      {showMax ? (
        <section className="list-card" aria-labelledby="max-title">
          <span id="max-title" className="list-card__title">
            Estimated max
          </span>
          {history.length >= 2 ? <E1rmChart points={history} /> : null}
          {best ? (
            <ListRow
              title="Now"
              sub={`Epley from ${kg(best.w)} × ${best.r}`}
              value={kg(best.e)}
              tone="accent"
            />
          ) : (
            <p className="empty">Log this exercise to see your estimated one-rep max.</p>
          )}
        </section>
      ) : null}

      {bySession.length ? (
        <ListCard label="History">
          {[
            ...bySession.map(({ s, text }) => (
              <ListRow
                key={s.id}
                title={formatDisplayDate(s.date as LocalDate)}
                sub={s.name}
                value={text}
              />
            )),
            first ? (
              <ListRow
                key="first"
                title="First logged"
                value={formatShortDate(first.date as LocalDate)}
                tone="muted"
              />
            ) : null,
          ]}
        </ListCard>
      ) : (
        <p className="empty">No sets logged yet.</p>
      )}
    </SubScreen>
  );
}
