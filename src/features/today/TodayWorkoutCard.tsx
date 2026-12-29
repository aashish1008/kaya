import { useToday } from '../../lib/useToday';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { logDiagnostic } from '../../db/repos/meta';
import { ChevronRight, Play } from 'lucide-react';
import { formatDisplayDate } from '../../domain/localDate';
import { Link, useNavigate } from 'react-router';
import { useDb } from '../../db/DbContext';
import { findInProgress } from '../../db/repos/training';
import { getProfile } from '../../db/repos/profile';
import { isLateSession, isTrainingTime } from '../../domain/trainingTime';
import { estimateMinutes } from '../plan/labels';
import { loadWeek } from '../plan/weekData';
import { startPlannedSession } from '../workout/sessionData';
import { swapOptions } from '../../lib/weekPlan';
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
    const profile = await getProfile(db);
    const time = isTrainingTime(profile?.training_time) ? profile.training_time : null;
    if (!week)
      return {
        time,
        open,
        day: null,
        plan: null,
        n: 0,
        total: 0,
        budget: 60,
        startsOn: null,
        canSwap: false,
      };
    // Before the program's first Monday the week index is clamped to 1: say when it starts.
    const startsOn = t < week.week.from ? week.week.from : null;
    const sessions = week.week.days.filter((d) => d.dayId != null && d.status !== 'rest');
    const day = week.week.days.find((d) => d.date === t) ?? null;
    const plan = day?.dayId ? (week.plans.get(day.dayId) ?? null) : null;
    const n = day ? sessions.findIndex((d) => d.date === day.date) + 1 : 0;
    const canSwap = day && !open ? swapOptions(week.week, day, t).length > 0 : false;
    return {
      time,
      open,
      day,
      plan,
      n,
      total: sessions.length,
      budget: week.budgetMin,
      startsOn,
      canSwap,
    };
  }, [db, t]);

  if (!data) return null;
  const { time, open, day, plan, n, total, budget, startsOn, canSwap } = data;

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

  if (startsOn && !open) {
    return (
      <section className="today-card today-card--rest" aria-label="Today">
        <span className="today-card__eyebrow">Program starts {formatDisplayDate(startsOn)}</span>
        <h2 className="today-card__title">Week 1 starts Monday</h2>
        <p className="today-card__list">
          Until then, weigh in each morning and log your food. Your first check-in uses it.
        </p>
        <Link to="/plan" className="today-card__link">
          See week 1 <ChevronRight size={16} aria-hidden="true" />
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
          See your plan <ChevronRight size={16} aria-hidden="true" />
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
      {time && status !== 'done' && status !== 'skipped' && status !== 'moved' ? (
        <>
          <p className="today-card__time">Planned for {time}</p>
          {isLateSession(time) ? (
            <p className="today-card__tip">
              Late session: caffeine is best stopped 6–8 h before bed, so you may want to skip it
              before this one.
            </p>
          ) : null}
        </>
      ) : null}
      <p className="today-card__list">{plan.items.map((i) => i.exercise.name).join(' · ')}</p>
      {status === 'done' ? (
        <p className="today-card__done">Done today. Nice work.</p>
      ) : status === 'skipped' || status === 'moved' ? (
        <Link to={`/plan/day/${day.date}`} className="today-card__link">
          {status === 'moved' ? 'Moved to Sunday' : 'Skipped'} · change{' '}
          <ChevronRight size={16} aria-hidden="true" />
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
      {canSwap && status !== 'done' ? (
        <Link to={`/plan/day/${day.date}/swap`} className="today-card__link">
          Do a different workout <ChevronRight size={16} aria-hidden="true" />
        </Link>
      ) : null}
    </section>
  );
}
