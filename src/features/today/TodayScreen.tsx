import { useToday } from '../../lib/useToday';
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarCheck, Flame, HardDriveDownload, Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { Delta } from '../../components/Delta';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useDb } from '../../db/DbContext';
import { stepsBetween, weights } from '../../db/repos/body';
import { foodLogFor } from '../../db/repos/food';
import { getMeta, setMeta } from '../../db/repos/meta';
import { getProfile, targetsOn } from '../../db/repos/profile';
import { currentStreak, dueCheckinOn } from '../../db/repos/weekly';
import { addDays, formatDisplayDate, isoWeekday } from '../../domain/localDate';
import { sumNutrients } from '../../domain/nutrition';
import { trendOn, trendSeries } from '../../domain/trend';
import { BACKUP_STALE_DAYS, backupLabel, daysSinceBackup } from '../../lib/backupStatus';
import { nowMs, timeZone } from '../../lib/clock';
import { kcalText } from '../food/foodNav';
import { useBackup } from '../me/useBackup';
import { loadWeek } from '../plan/weekData';
import { WeighInSheet } from '../progress/WeighInSheet';
import { StepsSheet } from './StepsSheet';
import { TodayFood } from './TodayFood';
import { TodayWorkoutCard } from './TodayWorkoutCard';
import './today.css';

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Today tab (Main.dc.html): workout, food, weight, steps, check-in and backup reminders. */
export function TodayScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const t = useToday();
  const [sheet, setSheet] = useState<'weigh' | 'steps' | null>(null);
  const backup = useBackup('today_backup');
  const data = useLiveQuery(async () => {
    const [week, rows, targets, w, steps, streak, due, opened, lastBackup, profile] =
      await Promise.all([
        loadWeek(db, null, t),
        foodLogFor(db, t),
        targetsOn(db, t),
        weights(db),
        stepsBetween(db, t, t),
        currentStreak(db, t),
        dueCheckinOn(db, t),
        getMeta<string>(db, 'checkin_opened_for'),
        getMeta<number>(db, 'last_backup_at'),
        getProfile(db),
      ]);
    return { week, rows, targets, w, steps, streak, due, opened, lastBackup, profile };
  }, [db, t]);

  // A missed check-in opens by itself once (PRD: "shown once on next open if missed").
  const missed = data?.due != null && data.due < t && data.opened !== data.due ? data.due : null;
  useEffect(() => {
    if (!missed) return;
    void setMeta(db, 'checkin_opened_for', missed).then(() => navigate(`/checkin/${missed}`));
  }, [db, missed, navigate]);

  if (!data) return null;
  const { week, rows, targets, w, steps, streak, due, lastBackup, profile } = data;

  const idx = week?.week.index ?? 0;
  const eyebrow =
    idx >= 1 && week && t >= week.week.from
      ? `${formatDisplayDate(t)} · Week ${idx} · ${week?.week.label.replace(/ week$/i, '')}`
      : formatDisplayDate(t);

  const series = trendSeries(
    w.map((x) => ({ date: x.date, weightKg: x.weight_kg })),
    t,
  );
  const trend = w.length ? trendOn(series, t) : null;
  const weekAgo = w.length ? trendOn(series, addDays(t, -7)) : null;
  const change = trend != null && weekAgo != null ? r1(trend - weekAgo) : null;
  const stepsToday = steps[0]?.steps ?? null;

  const days = daysSinceBackup(lastBackup, nowMs(), timeZone());
  const checkinDay = profile ? isoWeekday(t) % 7 === profile.checkin_weekday : false;
  const showBackup = (checkinDay && days !== 0) || (days != null && days >= BACKUP_STALE_DAYS);

  return (
    <>
      <ScreenHeader
        title="Today"
        eyebrow={eyebrow}
        action={
          streak.weeks > 0 ? (
            <span className="today-streak">
              <Flame size={16} aria-hidden="true" />
              {streak.weeks}-week streak
            </span>
          ) : undefined
        }
      />

      {due ? (
        <Link to={`/checkin/${due}`} className="today-banner">
          <CalendarCheck size={20} aria-hidden="true" />
          <span>
            <span className="today-banner__title">Weekly check-in</span>
            <span className="today-banner__sub">
              {due === t ? 'Ready today' : `From ${formatDisplayDate(due)}`} · review and set next
              week&apos;s targets
            </span>
          </span>
        </Link>
      ) : null}

      <TodayWorkoutCard />
      <TodayFood eaten={sumNutrients(rows)} targets={targets ?? null} />

      <div className="today-tiles">
        <Link to="/progress" className="today-tile">
          <span className="today-tile__label">Weight · trend</span>
          <span className="today-tile__value">
            {trend != null ? trend.toFixed(1) : '–'} <span className="today-tile__unit">kg</span>
          </span>
          {change != null ? (
            <span className={`today-tile__sub${change < 0 ? ' tone-good' : ''}`}>
              <Delta value={change} text={`${Math.abs(change).toFixed(1)} kg this week`} />
            </span>
          ) : (
            <span className="today-tile__sub">Weigh in each morning</span>
          )}
        </Link>
        <button
          type="button"
          className="today-tile"
          aria-label={`Steps: ${stepsToday != null ? kcalText(stepsToday) : 'none yet'}${targets ? `, goal ${kcalText(targets.steps)}` : ''}. Edit`}
          onClick={() => setSheet('steps')}
        >
          <span className="today-tile__label">Steps</span>
          <span className="today-tile__value">
            {stepsToday != null ? kcalText(stepsToday) : '–'}
          </span>
          <span className="today-tile__sub">
            {targets ? `Goal ${kcalText(targets.steps)}` : 'Tap to enter'}
          </span>
        </button>
      </div>

      <div className="today-actions">
        <Link to="/food/add" className="today-action">
          <Plus size={16} aria-hidden="true" /> Log food
        </Link>
        <button type="button" className="today-action" onClick={() => setSheet('weigh')}>
          <Plus size={16} aria-hidden="true" /> Weigh in
        </button>
      </div>

      {showBackup ? (
        <section className="today-backup" aria-labelledby="backup-title">
          <HardDriveDownload size={20} aria-hidden="true" />
          <div className="today-backup__text">
            <h2 id="backup-title" className="today-backup__title">
              Weekly backup
            </h2>
            <p className="today-backup__sub">
              {backupLabel(days)}. Save a copy to Files so a lost phone never loses your logs.
            </p>
            <button
              type="button"
              className="btn-lg btn-lg--secondary"
              disabled={backup.busy}
              onClick={() => void backup.run()}
            >
              {backup.busy ? 'Making backup…' : 'Back up now'}
            </button>
            <p className="today-backup__sub" role="status" aria-live="polite">
              {backup.message ?? ''}
            </p>
          </div>
        </section>
      ) : null}

      {sheet === 'weigh' ? <WeighInSheet onClose={() => setSheet(null)} /> : null}
      {sheet === 'steps' ? (
        <StepsSheet date={t} current={stepsToday} onClose={() => setSheet(null)} />
      ) : null}
    </>
  );
}
