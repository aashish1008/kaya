import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router';
import { ListCard, ListRow, SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { logDiagnostic } from '../../db/repos/meta';
import {
  clearOverride,
  LastExerciseError,
  moveInDay,
  moveSession,
  removeFromDay,
  resetDay,
  skipSession,
} from '../../db/repos/plan';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { removalWarnings } from '../../domain/prescription';
import { findInProgress, startSession } from '../../db/repos/training';
import {
  formatDisplayDate,
  formatShortDate,
  isLocalDate,
  type LocalDate,
} from '../../domain/localDate';
import { today } from '../../lib/clock';
import { currentWeekIndex, sundayFor } from '../../lib/weekPlan';
import { estimateMinutes, muscleLabel, restLabel, setsReps, weightText } from './labels';
import { loadWeek, musclesOf, plannedWeekVolume, timesInWeek } from './weekData';
import '../../components/screen.css';

type Cardio = { kind: string; minutes: [number, number]; modes: string[] };

/** Day detail (mockup DayDetail): the session's exercises, Start now, Skip, Move to Sunday. */
export function DayDetailScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { date: param } = useParams();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<null | {
    title: string;
    message: string;
    label: string;
    action: () => Promise<unknown>;
  }>(null);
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

  const dayId = plan.day.id;
  const inProgressHere = open?.session.program_day_id === dayId && open.session.date === day.date;
  const askRemove = (it: (typeof plan.items)[number]) => {
    const warn = removalWarnings(
      plannedWeekVolume(week),
      { sets: it.pe.sets, muscles: musclesOf(it.exercise), times: timesInWeek(week, dayId) },
      week.profile.level,
    );
    const remove = () =>
      removeFromDay(db, dayId, it.exercise.id).catch((e: unknown) => {
        if (!(e instanceof LastExerciseError)) throw e;
      });
    if (!warn.length) return void run(remove);
    setConfirm({
      title: `Remove ${it.exercise.name}?`,
      message: warn
        .map(
          (w) =>
            `${muscleLabel(w.muscle)} drops to ${Math.round(w.sets * 10) / 10} sets this week (aim ${w.band.min}–${w.band.max}).`,
        )
        .join(' ')
        .concat(' Remove anyway?'),
      label: 'Remove anyway',
      action: remove,
    });
  };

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
        editing ? (
          <div className="bottom-actions__row">
            <button
              type="button"
              className="btn-lg btn-lg--secondary"
              disabled={busy}
              onClick={() => navigate(`/plan/day/${day.date}/add`)}
            >
              Add exercise
            </button>
            <button
              type="button"
              className="btn-lg btn-lg--primary"
              onClick={() => setEditing(false)}
            >
              Done
            </button>
          </div>
        ) : day.status === 'moved' || day.status === 'skipped' ? (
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
      <div className="chip-row">
        {plan.custom ? <span className="tag">Your version</span> : null}
        {!editing ? (
          <button
            type="button"
            className="pill"
            disabled={inProgressHere}
            onClick={() => setEditing(true)}
          >
            Edit day
          </button>
        ) : plan.custom ? (
          <button
            type="button"
            className="pill"
            disabled={busy}
            onClick={() =>
              setConfirm({
                title: 'Reset to suggested',
                message: 'Go back to the suggested exercises for this day?',
                label: 'Reset',
                action: () => resetDay(db, dayId),
              })
            }
          >
            Reset to suggested
          </button>
        ) : null}
      </div>
      {inProgressHere ? <p className="hint">Finish today's workout first.</p> : null}
      {editing ? (
        <section className="list-card" aria-label="Exercises">
          {plan.items.map((it, i) => (
            <div key={it.pe.id} className="edit-row" role="group" aria-label={it.exercise.name}>
              <span className="edit-row__main">
                <span className="edit-row__title">{it.exercise.name}</span>
                <span className="edit-row__sub">{setsReps(it.pe)}</span>
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label="Move up"
                disabled={busy || i === 0}
                onClick={() => void run(() => moveInDay(db, dayId, it.exercise.id, -1))}
              >
                <ChevronUp size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Move down"
                disabled={busy || i === plan.items.length - 1}
                onClick={() => void run(() => moveInDay(db, dayId, it.exercise.id, 1))}
              >
                <ChevronDown size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="text-btn"
                disabled={busy || plan.items.length === 1}
                onClick={() => askRemove(it)}
              >
                Remove
              </button>
            </div>
          ))}
        </section>
      ) : (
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
      )}
      {confirm ? (
        <ConfirmSheet
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.label}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const c = confirm;
            setConfirm(null);
            void run(c.action);
          }}
        />
      ) : null}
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
