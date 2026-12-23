import { useToday } from '../../lib/useToday';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { logDiagnostic } from '../../db/repos/meta';
import { Play } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { useDb } from '../../db/DbContext';
import { findInProgress } from '../../db/repos/training';
import { estimateMinutes } from '../plan/labels';
import { loadWeek } from '../plan/weekData';
import { startPlannedSession } from '../workout/sessionData';
import './today.css';

/** Today's workout card (mockup Main): day n of 6, exercises, Start or Resume. */
export function TodayWorkoutCard() {
  const db = useDb();
  const navigate = useNavigate();
  const t = useToday();
  const [starting, setStarting] = useState(false);
  const data = useLiveQuery(async () => {
    const week = await loadWeek(db, null, t);
    const open = await findInProgress(db);
    if (!week) return { open, day: null, plan: null, n: 0, total: 0, budget: 60 };
    const sessions = week.week.days.filter((d) => d.dayId != null && d.status !== 'rest');
    const day = week.week.days.find((d) => d.date === t) ?? null;
    const plan = day?.dayId ? (week.plans.get(day.dayId) ?? null) : null;
    const n = day ? sessions.findIndex((d) => d.date === day.date) + 1 : 0;
    return { open, day, plan, n, total: sessions.length, budget: week.budgetMin };
  }, [db, t]);

  if (!data) return null;
  const { open, day, plan, n, total, budget } = data;

  if (open) {
    return (
      <section className="today-card" aria-label="Workout in progress">
        <span className="today-card__eyebrow">Workout in progress</span>
        <h2 className="today-card__title">{open.session.name}</h2>
        <p className="today-card__list">
          {open.sets.filter((s) => s.completed === 1 && s.is_warmup === 0).length} sets logged so
          far.
        </p>
        <Link to="/workout" className="today-card__btn">
          <Play size={16} fill="currentColor" aria-hidden="true" /> Resume workout
        </Link>
      </section>
    );
  }

  if (!day || !plan || day.status === 'rest') {
    return (
      <section className="today-card today-card--rest" aria-label="Today">
        <span className="today-card__eyebrow">Rest day</span>
        <h2 className="today-card__title">Rest and recover</h2>
        <p className="today-card__list">Weigh in, measure, and get your steps in.</p>
        <Link to="/plan" className="today-card__link">
          See your plan ›
        </Link>
      </section>
    );
  }

  const status = day.status;
  const start = async () => {
    if (starting) return;
    setStarting(true);
    try {
      await startPlannedSession(db, plan);
      navigate('/workout');
    } catch (e) {
      await logDiagnostic(db, e, { screen: 'today' });
      setStarting(false);
    }
  };
  return (
    <section className="today-card" aria-label="Today's workout">
      <div className="today-card__top">
        <span className="today-card__eyebrow">
          Workout · Day {n} of {total}
        </span>
        <span className="today-card__eyebrow">
          ≈ {estimateMinutes(plan.items.map((i) => i.pe))}
          {plan.custom ? '' : ` of ${budget}`} min
        </span>
      </div>
      <h2 className="today-card__title">{plan.day.name}</h2>
      <p className="today-card__list">{plan.items.map((i) => i.exercise.name).join(' · ')}</p>
      {status === 'done' ? (
        <p className="today-card__done">Done today. Nice work.</p>
      ) : status === 'skipped' || status === 'moved' ? (
        <Link to={`/plan/day/${day.date}`} className="today-card__link">
          {status === 'moved' ? 'Moved to Sunday' : 'Skipped'} · change ›
        </Link>
      ) : (
        <button
          type="button"
          className="today-card__btn"
          disabled={starting}
          onClick={() => void start()}
        >
          <Play size={16} fill="currentColor" aria-hidden="true" /> Start workout
        </button>
      )}
    </section>
  );
}
