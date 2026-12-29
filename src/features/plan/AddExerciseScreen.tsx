import { useState } from 'react';
import { Check, Info, Plus } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { logDiagnostic } from '../../db/repos/meta';
import { addManyToDay } from '../../db/repos/plan';
import { findInProgress } from '../../db/repos/training';
import type { Exercise } from '../../db/schema';
import { ExercisePreviewSheet } from '../exercise/ExercisePreviewSheet';
import { isLocalDate, type LocalDate } from '../../domain/localDate';
import { volumeBand, type Muscle } from '../../domain/volume';
import { today } from '../../lib/clock';
import { currentWeekIndex } from '../../lib/weekPlan';
import { usableWith } from './equipmentFit';
import { MUSCLE_ORDER, muscleLabel } from './labels';
import { loadWeek, plannedWeekVolume } from './weekData';
import '../../components/screen.css';

const SUGGESTED_MAX = 6;

/** Add exercise (v0.5.2): pick from the library; suggestions for muscles the week is short of. */
export function AddExerciseScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { date: param } = useParams();
  const [busy, setBusy] = useState(false);
  // Picked exercise ids, in the order tapped (v1.1.0: add several at once).
  const [picked, setPicked] = useState<string[]>([]);
  const [preview, setPreview] = useState<Exercise | null>(null);
  const t = today();
  const date = param && isLocalDate(param) ? (param as LocalDate) : null;
  const back = date ? `/plan/day/${date}?edit=1` : '/plan';

  const data = useLiveQuery(async () => {
    if (!date) return null;
    const start = (await db.schedule.toArray())[0]?.start_date;
    if (!start) return null;
    const week = await loadWeek(db, currentWeekIndex(start, date), t);
    const dayId = week?.week.days.find((d) => d.date === date)?.dayId;
    const plan = dayId ? week?.plans.get(dayId) : undefined;
    if (!week || !plan) return null;
    const inDay = new Set(plan.items.map((i) => i.exercise.id));
    const all = (await db.exercise.toArray()).filter(
      (e) => !inDay.has(e.id) && usableWith(e, week.profile.equipment),
    );
    const open = await findInProgress(db);
    return {
      week,
      plan,
      all,
      volume: plannedWeekVolume(week),
      locked: open?.session.program_day_id === plan.day.id,
    };
  }, [db, date, t]);

  if (data === undefined) return null;
  if (!data) {
    return (
      <SubScreen title="Add exercise" backTo={back}>
        <p className="empty">This day has no workout.</p>
      </SubScreen>
    );
  }
  const { week, plan, all, volume, locked } = data;
  if (locked) {
    return (
      <SubScreen title="Add exercise" backTo={back}>
        <p className="hint">Finish the {plan.day.name} workout in progress first.</p>
      </SubScreen>
    );
  }
  const fitted = Object.fromEntries(plan.items.map((i) => [i.exercise.id, i.pe.sets]));
  const level = week.profile.level;
  const short = (m: Muscle) => {
    const band = volumeBand(level, m);
    const have = volume[m] ?? 0;
    return have < band.min ? 0 : have < (band.min + band.max) / 2 ? 1 : 2;
  };
  const suggested = all
    .filter((e) => short(e.primary_muscle as Muscle) < 2)
    .sort(
      (a, b) =>
        short(a.primary_muscle as Muscle) - short(b.primary_muscle as Muscle) ||
        (volume[a.primary_muscle as Muscle] ?? 0) - (volume[b.primary_muscle as Muscle] ?? 0),
    )
    .slice(0, SUGGESTED_MAX);

  const add = async () => {
    const chosen = picked.flatMap((id) => all.find((e) => e.id === id) ?? []);
    if (!chosen.length) return;
    setBusy(true);
    try {
      await addManyToDay(db, plan.day.id, chosen, level, fitted);
      navigate(-1);
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'add_exercise' });
      setBusy(false);
    }
  };

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const pick = (ex: Exercise) => (
    <div key={ex.id} className="pick-row">
      <button
        type="button"
        className="list-row"
        disabled={busy}
        aria-label={ex.name}
        aria-pressed={picked.includes(ex.id)}
        onClick={() => toggle(ex.id)}
      >
        <span className="list-row__main">
          <span className="list-row__title">{ex.name}</span>
          <span className="list-row__sub">
            {[ex.primary_muscle, ...ex.secondary_muscles.slice(0, 1)].map(muscleLabel).join(' · ')}
          </span>
        </span>
        {picked.includes(ex.id) ? (
          <Check size={20} aria-hidden="true" className="list-row__value tone-accent" />
        ) : (
          <Plus size={20} aria-hidden="true" className="list-row__value" />
        )}
      </button>
      <button
        type="button"
        className="pick-row__preview"
        disabled={busy}
        aria-label={`Preview ${ex.name}`}
        onClick={() => setPreview(ex)}
      >
        <Info size={22} aria-hidden="true" />
      </button>
    </div>
  );
  const n = picked.length;

  return (
    <SubScreen
      eyebrow={plan.day.name}
      title="Add exercise"
      backTo={back}
      backLabel="Back to day"
      actions={
        <button
          type="button"
          className="btn-lg btn-lg--primary"
          disabled={busy || n === 0}
          onClick={() => void add()}
        >
          {n === 0 ? 'Add exercises' : `Add ${n} ${n === 1 ? 'exercise' : 'exercises'}`}
        </button>
      }
    >
      <p className="muted-note">Tap to pick one or more, then add them together.</p>
      {suggested.length ? (
        <section className="list-card" aria-labelledby="sec-suggested">
          <h2 id="sec-suggested" className="list-card__title">
            Suggested
          </h2>
          <p className="muted-note">Muscles below their weekly target.</p>
          {suggested.map(pick)}
        </section>
      ) : null}
      {MUSCLE_ORDER.map((m) => {
        const list = all.filter((e) => e.primary_muscle === m);
        if (!list.length) return null;
        return (
          <section key={m} className="list-card" aria-labelledby={`sec-${m}`}>
            <h2 id={`sec-${m}`} className="list-card__title">
              {muscleLabel(m)}
            </h2>
            {list.map(pick)}
          </section>
        );
      })}
      {preview ? (
        <ExercisePreviewSheet
          exercise={preview}
          actionLabel={picked.includes(preview.id) ? 'Remove from picks' : 'Pick this exercise'}
          onAction={() => {
            toggle(preview.id);
            setPreview(null);
          }}
          onClose={() => setPreview(null)}
        />
      ) : null}
    </SubScreen>
  );
}
