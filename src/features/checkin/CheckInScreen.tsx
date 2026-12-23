import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate, useParams } from 'react-router';
import { SubScreen } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { logDiagnostic } from '../../db/repos/meta';
import { checkinHistory } from '../../db/repos/profile';
import { loadCheckin, saveCheckinDecision, type CheckinEventKind } from '../../db/repos/weekly';
import { addDays, formatDisplayDate, isLocalDate, type LocalDate } from '../../domain/localDate';
import { useToastStore } from '../../stores/toastStore';
import { kcalText } from '../food/foodNav';
import { Delta } from '../../components/Delta';
import { DEFICIT_MAX_KCAL } from '../../domain/constants';
import { EVENT_CHIPS, recommendationTitle } from './checkinText';
import './checkin.css';

/** Weekly check-in (CheckIn.dc.html): the week in numbers, one recommendation, Keep or Accept. */
export function CheckInScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const show = useToastStore((s) => s.show);
  const param = useParams().date ?? '';
  const date = isLocalDate(param) ? (param as LocalDate) : null;
  const [events, setEvents] = useState<CheckinEventKind[]>([]);
  const [busy, setBusy] = useState(false);
  const data = useLiveQuery(async () => {
    if (!date) return { summary: null, saved: undefined };
    const [summary, history] = await Promise.all([loadCheckin(db, date), checkinHistory(db)]);
    return { summary, saved: history.find((h) => h.week_start === addDays(date, -6)) };
  }, [db, date]);

  if (!data) return null;
  const { summary: s, saved } = data;
  if (!date || !s) {
    return (
      <SubScreen title="Weekly check-in" backTo="/">
        <p className="empty">There is no check-in for this date.</p>
      </SubScreen>
    );
  }

  const weeks =
    s.reviewWeeks.length > 1 ? `weeks ${s.reviewWeeks.join('–')}` : `week ${s.reviewWeeks[0] ?? 1}`;
  const eyebrow = `${formatDisplayDate(date)} · ${weeks}`;
  const decide = async (accepted: boolean) => {
    setBusy(true);
    try {
      await saveCheckinDecision(db, s, { accepted, events });
      if (accepted) {
        navigate(`/checkin/${date}/targets`, { replace: true });
      } else {
        show('Check-in saved. Targets unchanged.');
        navigate('/', { replace: true });
      }
    } catch (e) {
      void logDiagnostic(db, e, { screen: 'checkin' });
      show("Couldn't save. Try again.");
      setBusy(false);
    }
  };
  const rec = s.recommendation;
  // Nothing changes: one Done button (saves the check-in) instead of Keep / Accept.
  const nothingToAccept = s.kcal === s.currentKcal && rec.stepsDelta === 0;

  return (
    <SubScreen
      title="Weekly check-in"
      eyebrow={eyebrow}
      backTo="/"
      actions={
        saved ? undefined : nothingToAccept ? (
          <button
            type="button"
            className="btn-lg btn-lg--primary"
            disabled={busy}
            onClick={() => void decide(false)}
          >
            Done
          </button>
        ) : (
          <div className="bottom-actions__row">
            <button
              type="button"
              className="btn-lg btn-lg--secondary"
              disabled={busy}
              onClick={() => void decide(false)}
            >
              Keep current
            </button>
            <button
              type="button"
              className="btn-lg btn-lg--primary"
              disabled={busy || events.length > 0}
              aria-describedby={events.length > 0 ? 'accept-off' : undefined}
              onClick={() => void decide(true)}
            >
              Accept
            </button>
          </div>
        )
      }
    >
      <div className="checkin-grid">
        <div className="checkin-tile">
          <span className="checkin-tile__label">Trend weight</span>
          <span className="checkin-tile__value">
            {s.trendKg != null ? s.trendKg.toFixed(2) : '–'}{' '}
            <span className="checkin-tile__unit">kg</span>
          </span>
          <span className="checkin-tile__sub">
            {s.weekRatePct != null ? (
              <Delta
                value={s.weekRatePct}
                text={`${Math.abs(s.weekRatePct).toFixed(1)} % a week`}
              />
            ) : (
              'Weigh in each morning'
            )}
          </span>
        </div>
        <div className="checkin-tile">
          <span className="checkin-tile__label">Food logged</span>
          <span className="checkin-tile__value">
            {s.daysLogged} / 7 <span className="checkin-tile__unit">days</span>
          </span>
          <span className="checkin-tile__sub">
            {s.avgKcal != null ? `avg ${kcalText(s.avgKcal)} kcal` : 'Nothing logged'}
          </span>
        </div>
        <div className="checkin-tile">
          <span className="checkin-tile__label">Waist</span>
          <span className="checkin-tile__value">
            {s.waistCm != null ? s.waistCm.toFixed(1) : '–'}{' '}
            <span className="checkin-tile__unit">cm</span>
          </span>
          <span className="checkin-tile__sub">
            {s.waistChangeCm == null ? (
              'Measure on Sunday'
            ) : s.waistChangeCm === 0 ? (
              'no change'
            ) : (
              <Delta value={s.waistChangeCm} text={`${Math.abs(s.waistChangeCm).toFixed(1)} cm`} />
            )}
          </span>
        </div>
        <div className="checkin-tile">
          <span className="checkin-tile__label">Maintenance</span>
          <span className="checkin-tile__value">≈ {kcalText(s.maintenance)}</span>
          <span className="checkin-tile__sub">
            {s.maintenanceFromLogs ? 'from your logs' : 'starting estimate'}
          </span>
        </div>
      </div>

      <section className="checkin-rec" aria-labelledby="rec-title">
        <span className="checkin-rec__eyebrow">Recommendation</span>
        <h2 id="rec-title" className="checkin-rec__title">
          {recommendationTitle(rec)}
        </h2>
        <p className="checkin-rec__text">
          {rec.message}
          {rec.kcalDelta !== 0 ? ` New target: ${kcalText(s.kcal)} kcal.` : ''}
        </p>
      </section>

      {s.floor ? (
        <p className="checkin-note">
          {s.floor === 'max_deficit'
            ? `Calories set to ${kcalText(s.kcal)} to stay within ${DEFICIT_MAX_KCAL} kcal of your maintenance.`
            : s.floor === 'bmr'
              ? `Calories kept at ${kcalText(s.kcal)} so they never drop below your resting needs.`
              : `Calories kept at the ${kcalText(s.kcal)} kcal minimum.`}
        </p>
      ) : null}
      {s.plateau ? (
        <p className="hint">
          Weight and waist have held steady for 3 weeks while you logged. This happens; the check-in
          above already accounts for it.
        </p>
      ) : null}
      {s.maintenanceNote ? <p className="checkin-note">{s.maintenanceNote}.</p> : null}

      {saved ? (
        <p className="checkin-note" role="status">
          Saved · {saved.accepted ? 'new targets accepted' : 'targets kept'}.
        </p>
      ) : (
        <fieldset className="checkin-events">
          <legend className="checkin-note">
            Started creatine, been ill or eaten very salty food this week? Tick it to skip this
            change; Kaya also pauses the maintenance estimate after creatine.
          </legend>
          <div className="chip-row">
            {EVENT_CHIPS.map((c) => {
              const on = events.includes(c.kind);
              return (
                <button
                  key={c.kind}
                  type="button"
                  className="chip"
                  aria-pressed={on}
                  onClick={() =>
                    setEvents(on ? events.filter((x) => x !== c.kind) : [...events, c.kind])
                  }
                >
                  {c.label}
                </button>
              );
            })}
          </div>
          {events.length > 0 ? (
            <p id="accept-off" className="checkin-note">
              Accept is off while a box is ticked; Keep current saves what you ticked.
            </p>
          ) : null}
        </fieldset>
      )}
    </SubScreen>
  );
}
