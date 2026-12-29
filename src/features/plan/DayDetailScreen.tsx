import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ListCard, ListRow, SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { logDiagnostic } from '../../db/repos/meta';
import {
  clearOverride,
  LastExerciseError,
  moveInDay,
  moveSession,
  removeManyFromDay,
  resetDay,
  skipSession,
} from '../../db/repos/plan';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { removalWarnings } from '../../domain/prescription';
import { findInProgress } from '../../db/repos/training';
import {
  formatDisplayDate,
  formatShortDate,
  isLocalDate,
  type LocalDate,
} from '../../domain/localDate';
import { today } from '../../lib/clock';
import { canUndoSwap, currentWeekIndex, sundayFor, swapOptions } from '../../lib/weekPlan';
import { dayShort, estimateMinutes, muscleLabel, restLabel, setsReps, weightText } from './labels';
import { startPlannedSession } from '../workout/sessionData';
import { loadWeek, musclesOf, plannedWeekVolume, timesInWeek } from './weekData';
import '../../components/screen.css';
import './plan.css';

type Cardio = { kind: string; minutes: [number, number]; modes: string[] };

/** Day detail (mockup DayDetail): the session's exercises, Start now, Skip, Move to Sunday. */
export function DayDetailScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const { date: param } = useParams();
  const [busy, setBusy] = useState(false);
  const [sp, setSp] = useSearchParams();
  const editing = sp.get('edit') === '1';
  const setEditing = (on: boolean) => setSp(on ? { edit: '1' } : {}, { replace: true });
  const [announce, setAnnounce] = useState('');
  // Exercises ticked for removal (v1.1.0: remove several at once).
  const [ticked, setTicked] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<null | {
    title: string;
    message: string;
    label: string;
    destructive: boolean;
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
  // No swap or undo while a workout is in progress (it would lose credit for that workout).
  const canSwap = !open && swapOptions(week.week, day, t).length > 0;
  const undoSwap = !open && canUndoSwap(week.week, day);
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
        if (!open) await startPlannedSession(db, p);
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
  // Edits change every date of this day, so any open workout of the same day locks them.
  const inProgressHere = open?.session.program_day_id === dayId;
  const isEditing = editing && !inProgressHere;
  const fitted = Object.fromEntries(plan.items.map((i) => [i.exercise.id, i.pe.sets]));
  const chosen = plan.items.filter((it) => ticked.includes(it.exercise.id));
  const keepsOne = chosen.length < plan.items.length;
  const askRemove = () => {
    if (!chosen.length || !keepsOne) return;
    const times = timesInWeek(week, dayId);
    const warn = removalWarnings(
      plannedWeekVolume(week),
      chosen.map((it) => ({ sets: it.pe.sets, muscles: musclesOf(it.exercise), times })),
      week.profile.level,
    );
    const names = chosen.map((it) => it.exercise.name);
    const remove = () =>
      removeManyFromDay(
        db,
        dayId,
        chosen.map((it) => it.exercise.id),
        fitted,
      ).then(
        () => {
          setTicked([]);
          setAnnounce(`${names.join(', ')} removed`);
        },
        (e: unknown) => {
          if (!(e instanceof LastExerciseError)) throw e;
        },
      );
    if (!warn.length) return void run(remove);
    setConfirm({
      title: chosen.length === 1 ? `Remove ${names[0]}?` : `Remove ${chosen.length} exercises?`,
      message: warn
        .map(
          (w) =>
            `${muscleLabel(w.muscle)}: down to ${Math.round(w.sets * 10) / 10} sets this week (aim ${w.band.min}\u2060–\u2060${w.band.max}).`,
        )
        .join(' ')
        .concat(' Remove anyway?'),
      label: 'Remove anyway',
      destructive: true,
      action: remove,
    });
  };

  const eyebrow = [
    formatDisplayDate(day.date),
    day.movedFrom ? `moved from ${formatShortDate(day.movedFrom).slice(0, 5)}` : null,
    day.swappedWith ? `swapped with ${dayShort(day.swappedWith)}` : null,
    plan.custom ? `≈ ${minutes} min` : `≈ ${minutes} of ${week.budgetMin} min`,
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
        isEditing && chosen.length ? (
          <>
            {!keepsOne ? <p className="muted-note">Keep at least one exercise.</p> : null}
            <div className="bottom-actions__row">
              <button
                type="button"
                className="btn-lg btn-lg--secondary"
                onClick={() => setTicked([])}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-lg btn-lg--secondary btn-lg--danger"
                disabled={busy || !keepsOne}
                onClick={askRemove}
              >
                Remove {chosen.length}
              </button>
            </div>
          </>
        ) : isEditing ? (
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
            {day.swappedWith ? (
              // A swapped day: Skip and Move to Sunday would break the pair; undo the swap first.
              undoSwap ? (
                <div className="bottom-actions__row">
                  <button
                    type="button"
                    className="btn-lg btn-lg--secondary"
                    disabled={busy}
                    onClick={() => void run(() => clearOverride(db, day.date))}
                  >
                    Undo swap
                  </button>
                </div>
              ) : null
            ) : (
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
            )}
          </>
        )
      }
    >
      {day.status === 'done' ? <p className="hint">Done. Nice work.</p> : null}
      {plan.custom || !isEditing ? (
        <div className="chip-row">
          {plan.custom ? <span className="tag tag--accent">Your version</span> : null}
          {!isEditing && canSwap ? (
            <Link className="btn-sm" to={`/plan/day/${day.date}/swap`}>
              Do a different workout
            </Link>
          ) : null}
          {!isEditing ? (
            <button
              type="button"
              className="btn-sm"
              disabled={inProgressHere}
              aria-describedby={inProgressHere ? 'edit-locked' : undefined}
              onClick={() => setEditing(true)}
            >
              Edit day
            </button>
          ) : plan.custom ? (
            <button
              type="button"
              className="btn-sm"
              disabled={busy}
              onClick={() =>
                setConfirm({
                  title: 'Reset to suggested',
                  message: 'Go back to the suggested exercises for this day?',
                  label: 'Reset',
                  destructive: true,
                  action: () => resetDay(db, dayId),
                })
              }
            >
              Reset to suggested
            </button>
          ) : null}
        </div>
      ) : null}
      {inProgressHere ? (
        <p id="edit-locked" className="hint">
          Finish the {plan.day.name} workout in progress first.
        </p>
      ) : null}
      {isEditing ? (
        <p className="muted-note">Changes apply to every {plan.day.name} in your plan.</p>
      ) : null}
      <p className="visually-hidden" aria-live="polite">
        {announce}
      </p>
      {isEditing ? (
        <section className="list-card" aria-label="Exercises">
          {plan.items.map((it, i) => (
            <div key={it.pe.id} style={{ display: 'contents' }}>
              {i > 0 ? <div className="list-card__divider" aria-hidden="true" /> : null}
              <div className="edit-row" role="group" aria-label={it.exercise.name}>
                <input
                  type="checkbox"
                  className="edit-row__tick"
                  aria-label={`Select ${it.exercise.name}`}
                  checked={ticked.includes(it.exercise.id)}
                  disabled={busy}
                  onChange={(e) =>
                    setTicked((t) =>
                      e.target.checked
                        ? [...t, it.exercise.id]
                        : t.filter((x) => x !== it.exercise.id),
                    )
                  }
                />
                <span className="edit-row__main">
                  <span className="edit-row__title">{it.exercise.name}</span>
                  <span className="edit-row__sub">{setsReps(it.pe)}</span>
                </span>
                <span className="edit-row__actions">
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Move ${it.exercise.name} up`}
                    disabled={busy || i === 0}
                    onClick={() =>
                      void run(async () => {
                        await moveInDay(db, dayId, it.exercise.id, -1, fitted);
                        setAnnounce(`${it.exercise.name} moved to ${i} of ${plan.items.length}`);
                      })
                    }
                  >
                    <ChevronUp size={20} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Move ${it.exercise.name} down`}
                    disabled={busy || i === plan.items.length - 1}
                    onClick={() =>
                      void run(async () => {
                        await moveInDay(db, dayId, it.exercise.id, 1, fitted);
                        setAnnounce(
                          `${it.exercise.name} moved to ${i + 2} of ${plan.items.length}`,
                        );
                      })
                    }
                  >
                    <ChevronDown size={20} aria-hidden="true" />
                  </button>
                </span>
              </div>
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
          destructive={confirm.destructive}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const c = confirm;
            setConfirm(null);
            void run(c.action);
          }}
        />
      ) : null}
      {cardio && !isEditing ? (
        <p className="hint">
          Cardio: {cardio.modes.join(' or ')} for {cardio.minutes[0]}–{cardio.minutes[1]} min at an
          easy pace, then the core work above.
        </p>
      ) : null}
      {sunday && day.status !== 'done' && !isEditing ? (
        <p className="hint">
          Gym closed or plans that day? Move this to Sunday {formatShortDate(sunday).slice(0, 5)}{' '}
          and the week stays complete.
        </p>
      ) : null}
    </SubScreen>
  );
}
