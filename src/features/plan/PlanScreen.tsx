import { ChevronRight } from 'lucide-react';
import { useToday } from '../../lib/useToday';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router';
import { ScreenHeader } from '../../components/ScreenHeader';
import { ListCard, ListRow } from '../../components/SubScreen';
import { useDb } from '../../db/DbContext';
import { LEVEL_MIN_WEEKS } from '../../domain/constants';
import { formatShortDate } from '../../domain/localDate';
import { weekRangeLabel, type DayStatus } from '../../lib/weekPlan';
import { muscleLabel } from './labels';
import { loadWeek, weekVolume } from './weekData';
import { dayShort } from './labels';
import '../../components/screen.css';
import './plan.css';

const LEVEL = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' } as const;
const WHY: Record<string, string> = {
  'Full-body week':
    'Each workout trains your whole body. Full Body A, B, A on Mon, Wed, Fri (B, A, B next time), cardio and core Tue and Thu, light arms Sat.',
  'Split week':
    '3–4 variants per muscle. Chest + triceps and back + biceps twice; legs and shoulders once.',
};
const TAG: Partial<Record<DayStatus, string>> = {
  done: 'Done',
  today: 'Today',
  missed: 'Missed',
  skipped: 'Skipped',
};

/** Plan tab (mockup Plan): this week Mon–Sun with statuses, the other week type, weekly sets. */
export function PlanScreen() {
  const db = useDb();
  const t = useToday();
  const current = useLiveQuery(() => loadWeek(db, null, t), [db, t]);
  const [showOther, setShowOther] = useState(false);
  const otherIndex = current ? current.week.index + (current.week.index % 2 === 1 ? 1 : -1) : null;
  const other = useLiveQuery(
    async () => (current && otherIndex && otherIndex >= 1 ? loadWeek(db, otherIndex, t) : null),
    [db, t, otherIndex],
  );
  const volume = useLiveQuery(async () => (current ? weekVolume(db, current) : []), [db, current]);

  if (!current) {
    return <ScreenHeader title="Your plan" />;
  }
  const data = showOther && other ? other : current;
  const w = data.week;
  const odd = current.week.index % 2 === 1;
  const tabs = [
    { label: `Wk ${odd ? current.week.index : (otherIndex ?? 1)} · Full body`, other: !odd },
    { label: `Wk ${odd ? (otherIndex ?? 2) : current.week.index} · Split`, other: odd },
  ];

  return (
    <>
      <ScreenHeader
        title="Your plan"
        eyebrow={`${LEVEL[current.profile.level]} · Week ${current.week.index}${current.profile.level === 'beginner' ? ` of ${LEVEL_MIN_WEEKS.beginner}` : ''} · ${weekRangeLabel(current.week.from, current.week.to)}`}
      />
      <div className="segmented" role="tablist" aria-label="Week type">
        {tabs.map((tab) => (
          <button
            key={tab.label}
            type="button"
            role="tab"
            aria-selected={showOther === tab.other}
            disabled={tab.other && !other}
            onClick={() => setShowOther(tab.other)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section className="plan-why">
        <span className="plan-why__title">
          {w.label} · {weekRangeLabel(w.from, w.to)}
        </span>
        <span className="plan-why__text">{WHY[w.label] ?? ''}</span>
        <Link to="/plan/workouts" className="plan-why__link">
          See every exercise, set and rep <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </section>

      <ol className="plan-days" aria-label={`${w.label} days`}>
        {w.days.map((d) => {
          const plan = d.dayId ? data.plans.get(d.dayId) : undefined;
          const isRest = d.status === 'rest';
          const tag =
            d.status === 'moved' && d.movedTo
              ? `Moved to ${formatShortDate(d.movedTo).slice(0, 5)}`
              : d.movedFrom
                ? 'Moved here'
                : (TAG[d.status] ?? (d.swappedWith ? 'Swapped' : ''));
          return (
            <li key={d.date}>
              <Link
                to={`/plan/day/${d.date}`}
                className={`plan-day plan-day--${d.status}`}
                aria-label={`${d.weekday} ${formatShortDate(d.date)}: ${isRest ? 'Rest' : (plan?.day.name ?? '')}${tag ? `, ${tag}` : ''}${d.swappedWith && tag !== 'Swapped' ? `, swapped with ${dayShort(d.swappedWith)}` : ''}`}
              >
                <span className="plan-day__wd">{d.weekday.toUpperCase()}</span>
                <span className="plan-day__main">
                  <span className="plan-day__title">
                    {isRest ? 'Rest' : (plan?.day.name ?? '')}
                  </span>
                  <span className="plan-day__sub">
                    {isRest
                      ? 'Weigh-in and measurements'
                      : (plan?.items.map((i) => i.exercise.name).join(' · ') ?? '')}
                  </span>
                </span>
                {tag ? (
                  <span className={`plan-day__tag plan-day__tag--${d.status}`}>{tag}</span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ol>

      {!showOther && volume && volume.length ? (
        <ListCard title="This week's sets">
          {volume.slice(0, 6).map((v) => (
            <ListRow
              key={v.muscle}
              title={muscleLabel(v.muscle)}
              value={`${Number(v.done.toFixed(1))} of ${Number(v.planned.toFixed(1))}`}
            />
          ))}
        </ListCard>
      ) : null}
    </>
  );
}
