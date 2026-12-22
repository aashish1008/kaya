import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router';
import { ListCard, ListRow, SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { logDiagnostic } from '../../db/repos/meta';
import { clearOverride, moveSession, skipSession } from '../../db/repos/plan';
import { findInProgress, startSession } from '../../db/repos/training';
import {
  formatDisplayDate,
  formatShortDate,
  isLocalDate,
  type LocalDate,
} from '../../domain/localDate';
import { today } from '../../lib/clock';
import { currentWeekIndex, sundayFor } from '../../lib/weekPlan';
import { estimateMinutes, restLabel, setsReps, weightText } from './labels';
import { loadWeek } from './weekData';
import '../../components/screen.css';

type Cardio = { kind: string; minutes: [number, number]; modes: string[] };

/** Day detail (mockup DayDetail): the session's exercises, Start now, Skip, Move to Sunday. */
export function DayDetailScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { date: param } = useParams();
  const [busy, setBusy] = useState(false);
  const t = today();
  const date = param && isLocalDate(param) ? (param as LocalDate) : null;
  const data = useLiveQuery(async () => {
    if (!date) return null;
    const schedule = await db.schedule.toArray();
    const start = schedule[0]?.start_date;
    if (!start) return null;
    const week = await loadWeek(db, currentWeekIndex(start, date), t);
    if (!week) return null;
    const day = week.week.days.find((d) => d.date === date);
    const plan = day?.dayId ? week.plans.get(day.dayId) : undefined;
    const states = plan
      ? await db.exercise_state.bulkGet(plan.items.map((i) => i.exercise.id))
      : [];
    const open = await findInProgress(db);
    return { week, day, plan, states, open };
  }, [db, date, t]);

  if (data === undefined) return null;
  if (!data || !data.day) {
    return (
      <SubScreen title="Day not in your plan" backTo="/plan">
        <p className="empty">This date is outside your program.</p>
      </SubScreen>
    );
  }
  const { week, day, plan, states, open } = data;
  const fail = (e: unknown) => void logDiagnostic(db, e, { screen: 'day_detail' });
  const sunday = sundayFor(week.week, day, t);
  const cardio = (plan?.day.cardio ?? null) as Cardio | null;
  const minutes = plan ? estimateMinutes(plan.items.map((i) => i.pe)) : 0;

  const run = async (action: () => Promise<unknown>, then?: () => void) => {
    setBusy(true);
    try {
      await action();
      then?.();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const start = (p: NonNullable<typeof plan>) =>
    run(
      async () => {
        if (!open) await startSession(db, { name: p.day.name, programDayId: p.day.id });
      },
      () => navigate('/workout'),
    );

  if (day.status === 'rest' || !plan) {
    return (
      <SubScreen eyebrow={formatDisplayDate(day.date)} title="Rest day" backTo="/plan">
        <p className="hint">Rest, weigh in and measure. A walk counts: aim for your step target.</p>
      </SubScreen>
    );
  }

  const eyebrow = [
    formatDisplayDate(day.date),
    day.movedFrom ? `moved from ${formatShortDate(day.movedFrom).slice(0, 5)}` : null,
    `≈ ${minutes} min`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <SubScreen
      eyebrow={eyebrow}
      title={plan.day.name}
      backTo="/plan"
      backLabel="Back to plan"
      actions={
        day.status === 'moved' || day.status === 'skipped' ? (
          <div className="bottom-actions__row">
            <button
              type="button"
              className="btn-lg btn-lg--secondary"
              disabled={busy}
              onClick={() => void run(() => clearOverride(db, day.date))}
            >
              {day.status === 'moved' ? 'Undo move' : 'Undo skip'}
            </button>
          </div>
        ) : day.status === 'done' ? null : (
          <>
            <div className="bottom-actions__row">
              <button
                type="button"
                className="btn-lg btn-lg--primary"
                disabled={busy}
                onClick={() => void start(plan)}
              >
                {open?.session.program_day_id === plan.day.id && open.session.date === day.date
                  ? 'Resume workout'
                  : open
                    ? `Go to open workout (${open.session.name})`
                    : 'Start now'}
              </button>
            </div>
            <div className="bottom-actions__row">
              <button
                type="button"
                className="btn-lg btn-lg--secondary"
                disabled={busy}
                onClick={() =>
                  void run(
                    () => skipSession(db, day.date, plan.day.id),
                    () => navigate('/plan'),
                  )
                }
              >
                Skip
              </button>
              {sunday ? (
                <button
                  type="button"
                  className="btn-lg btn-lg--secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () => moveSession(db, day.date, plan.day.id, sunday),
                      () => navigate('/plan'),
                    )
                  }
                >
                  Move to Sunday
                </button>
              ) : null}
            </div>
          </>
        )
      }
    >
      {day.status === 'done' ? <p className="hint">Done. Nice work.</p> : null}
      <ListCard label="Exercises">
        {plan.items.map((it, i) => (
          <ListRow
            key={it.pe.id}
            title={it.exercise.name}
            sub={`${setsReps(it.pe)}${it.pe.rest_sec >= 90 ? ` · rest ${restLabel(it.pe.rest_sec)}` : ''}`}
            value={weightText(it.exercise, states[i]?.current_weight_kg ?? null)}
            onClick={() =>
              navigate(`/exercise/${it.exercise.id}?pe=${encodeURIComponent(it.pe.id)}`)
            }
            label={`${it.exercise.name}, details`}
          />
        ))}
      </ListCard>
      {cardio ? (
        <p className="hint">
          Cardio: {cardio.modes.join(' or ')} for {cardio.minutes[0]}–{cardio.minutes[1]} min at an
          easy pace, then the core work above.
        </p>
      ) : null}
      {sunday && day.status !== 'done' ? (
        <p className="hint">
          Gym closed or plans that day? Move this to Sunday {formatShortDate(sunday).slice(0, 5)}{' '}
          and the week stays complete.
        </p>
      ) : null}
    </SubScreen>
  );
}
