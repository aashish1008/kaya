import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { logDiagnostic } from '../../db/repos/meta';
import { clearOverride, swapSessions } from '../../db/repos/plan';
import { isLocalDate, type LocalDate } from '../../domain/localDate';
import { today } from '../../lib/clock';
import { currentWeekIndex, swapOptions } from '../../lib/weekPlan';
import { useToastStore } from '../../stores/toastStore';
import { dayShort } from './labels';
import { loadWeek } from './weekData';
import '../../components/screen.css';

const STATUS: Record<string, string> = { missed: 'missed', today: 'today', upcoming: 'upcoming' };

/** Do a different workout (v1.2.0): swap this day's workout with another day of the week. */
export function SwapDayScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const show = useToastStore((s) => s.show);
  const { date: param } = useParams();
  const [busy, setBusy] = useState(false);
  const t = today();
  const date = param && isLocalDate(param) ? (param as LocalDate) : null;
  const data = useLiveQuery(async () => {
    if (!date) return null;
    const start = (await db.schedule.toArray())[0]?.start_date;
    if (!start) return null;
    const week = await loadWeek(db, currentWeekIndex(start, date), t);
    const day = week?.week.days.find((d) => d.date === date);
    return week && day ? { week, day } : null;
  }, [db, date, t]);

  if (data === undefined) return null;
  const back = date ? `/plan/day/${date}` : '/plan';
  if (!data) {
    return (
      <SubScreen title="Do a different workout" backTo={back}>
        <p className="empty">This date is outside your program.</p>
      </SubScreen>
    );
  }
  const { week, day } = data;
  const name = (id: string | null) => (id ? (week.plans.get(id)?.day.name ?? id) : '');
  const options = swapOptions(week.week, day);

  const pick = async (other: LocalDate) => {
    setBusy(true);
    try {
      await swapSessions(db, day.date, other, t);
      show(`Swapped with ${dayShort(other)}`, () => clearOverride(db, day.date));
      navigate(`/plan/day/${day.date}`, { replace: true });
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'swap_day' });
      show("Couldn't swap. Nothing was changed.");
      setBusy(false);
    }
  };

  return (
    <SubScreen
      historyBack
      title="Do a different workout"
      eyebrow={`Instead of ${name(day.dayId)} · ${dayShort(day.date)}`}
      backTo={back}
    >
      <p className="muted-note">
        Pick the workout you want to do. The two days swap for this week only, so nothing is lost
        from the week.
      </p>
      {options.length ? (
        <div className="list-card">
          {options.map((o) => (
            <button
              key={o.date}
              type="button"
              className="list-row"
              disabled={busy}
              onClick={() => void pick(o.date)}
            >
              <span className="list-row__main">
                <span className="list-row__title">{name(o.dayId)}</span>
                <span className="list-row__sub">
                  {dayShort(o.date)} · {STATUS[o.status] ?? o.status}
                </span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="empty">No other workout this week can be swapped.</p>
      )}
    </SubScreen>
  );
}
