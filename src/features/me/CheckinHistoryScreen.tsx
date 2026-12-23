import { useToday } from '../../lib/useToday';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { checkinHistory, firstSchedule, getProfile } from '../../db/repos/profile';
import { dueCheckinOn } from '../../db/repos/weekly';
import { FIRST_CHECKIN_AFTER_DAYS } from '../../domain/constants';
import { addDays, formatDisplayDate, isoWeekday } from '../../domain/localDate';
import { kcalText } from '../food/foodNav';
import './me.css';

/** Weekly check-in history (PRD Me: weight change, avg kcal, adherence, TDEE, adjustment). */
export function CheckinHistoryScreen() {
  const db = useDb();
  const t = useToday();
  const data = useLiveQuery(async () => {
    const [history, due, first, profile] = await Promise.all([
      checkinHistory(db),
      dueCheckinOn(db, t),
      firstSchedule(db),
      getProfile(db),
    ]);
    return { history, due, first, profile };
  }, [db, t]);
  if (!data) return null;
  const { history, due, first, profile } = data;
  let firstDay = first ? addDays(first.start_date, FIRST_CHECKIN_AFTER_DAYS) : null;
  while (firstDay && profile && isoWeekday(firstDay) % 7 !== profile.checkin_weekday) {
    firstDay = addDays(firstDay, 1);
  }
  return (
    <SubScreen title="Weekly check-ins" backTo="/me">
      {due ? (
        <Link to={`/checkin/${due}`} className="btn-lg btn-lg--primary">
          Check-in for {formatDisplayDate(due)}
        </Link>
      ) : null}
      {history.length === 0 ? (
        <p className="empty">
          {firstDay && firstDay >= t
            ? `Your first check-in is on ${formatDisplayDate(firstDay)}.`
            : 'No check-ins yet.'}
        </p>
      ) : (
        <section className="list-card" aria-label="Past check-ins">
          {history.map((h, i) => (
            <div key={h.id} style={{ display: 'contents' }}>
              {i > 0 ? <div className="list-card__divider" aria-hidden="true" /> : null}
              <Link to={`/checkin/${addDays(h.week_start, 6)}`} className="list-row">
                <span className="list-row__main">
                  <span className="list-row__title">
                    {formatDisplayDate(addDays(h.week_start, 6))}
                  </span>
                  <span className="list-row__sub">
                    {[
                      h.pct_change != null
                        ? `${h.pct_change < 0 ? 'down' : h.pct_change > 0 ? 'up' : 'flat'} ${Math.abs(h.pct_change).toFixed(1)} % a week`
                        : null,
                      `${h.days_logged}/7 days logged`,
                      h.avg_kcal != null ? `avg ${kcalText(h.avg_kcal)} kcal` : null,
                      h.tdee_used != null ? `maintenance ≈ ${kcalText(h.tdee_used)}` : null,
                      h.recommendation,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <span className={`list-row__value tone-${h.accepted ? 'accent' : 'muted'}`}>
                  {h.accepted ? 'Accepted' : 'Kept'}
                </span>
              </Link>
            </div>
          ))}
        </section>
      )}
    </SubScreen>
  );
}
