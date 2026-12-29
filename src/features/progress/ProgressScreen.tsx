import { ChangeText } from '../../components/ChangeText';
import { useToday } from '../../lib/useToday';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router';
import { ScreenHeader } from '../../components/ScreenHeader';
import { TrendChart, type ChartPoint } from '../../components/TrendChart';
import { useDb } from '../../db/DbContext';
import { measurements, photos, weights } from '../../db/repos/body';
import { activeGoals, currentSchedule, getProfile } from '../../db/repos/profile';
import { liftHistory } from '../../db/repos/training';
import {
  bestE1rmByDate,
  bodyFatSeries,
  measurementChange,
  rangeStart,
  topLifts,
  type ProgressRange,
} from '../../domain/body';
import { NAVY_ERROR_LABEL } from '../../domain/constants';
import { type LocalDate } from '../../domain/localDate';
import { trendSeries } from '../../domain/trend';
import { WeighInSheet } from './WeighInSheet';
import { dateOnly, isGoodChange, SITES } from './progressText';
import '../../components/screen.css';
import './progress.css';

type Metric = 'weight' | 'waist' | 'bodyfat' | 'strength';
const METRICS: { value: Metric; label: string }[] = [
  { value: 'weight', label: 'Weight' },
  { value: 'waist', label: 'Waist' },
  { value: 'bodyfat', label: 'Body fat' },
  { value: 'strength', label: 'Strength' },
];
const RANGES: { value: ProgressRange; label: string }[] = [
  { value: '4w', label: '4 W' },
  { value: '12w', label: '12 W' },
  { value: 'all', label: 'All' },
];
const RANGE_WORDS: Record<ProgressRange, string> = {
  '4w': 'the last 4 weeks',
  '12w': 'the last 12 weeks',
  all: 'all time',
};

/** Progress tab (Progress.dc.html): trends, the measurement grid and photos. */
export function ProgressScreen() {
  const db = useDb();
  const t = useToday();
  const [metric, setMetric] = useState<Metric>('weight');
  const [range, setRange] = useState<ProgressRange>('12w');
  const [lift, setLift] = useState<string | null>(null);
  const [weighing, setWeighing] = useState(false);

  const data = useLiveQuery(async () => {
    const [w, m, goals, profile, schedule, lifts, pics, exercises] = await Promise.all([
      weights(db),
      measurements(db),
      activeGoals(db),
      getProfile(db),
      currentSchedule(db),
      liftHistory(db),
      photos(db),
      db.exercise.toArray(),
    ]);
    return { w, m, goals, profile, schedule, lifts, pics, exercises };
  }, [db]);
  if (!data) return null;
  const { w, m, goals, profile, schedule, lifts, pics, exercises } = data;

  const from = rangeStart(range, t);
  const inRange = <T extends { date: LocalDate }>(rows: readonly T[]) =>
    from ? rows.filter((r) => r.date >= from) : [...rows];
  const goal = (kind: 'weight' | 'waist') =>
    goals.find((g) => g.kind === kind)?.target_value ?? null;

  // Lifts for Strength: the most-logged compound lifts with a weight.
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const liftIds = topLifts(
    lifts.map((l) => {
      const ex = byId.get(l.exerciseId);
      return {
        exerciseId: l.exerciseId,
        sessions: l.sessions,
        compound: ex?.mechanic === 'compound',
        loaded: ex?.load === 'external',
      };
    }),
  );
  const liftId = lift && liftIds.includes(lift) ? lift : (liftIds[0] ?? null);
  const liftSeries = liftId
    ? bestE1rmByDate(lifts.find((l) => l.exerciseId === liftId)?.sets ?? []).map((p) => ({
        date: p.date,
        value: p.e1rm,
      }))
    : [];

  let raw: ChartPoint[] = [];
  let line: ChartPoint[];
  let goalValue: number | null = null;
  let unit = 'kg';
  let name = 'Weight trend';
  // Body fat is an estimate ± 3–4 %: a decimal would suggest precision it doesn't have.
  const decimals = metric === 'bodyfat' ? 0 : 1;
  if (metric === 'weight') {
    const series = trendSeries(
      w.map((r) => ({ date: r.date, weightKg: r.weight_kg })),
      t,
    );
    line = inRange(series).map((p) => ({ date: p.date, value: p.trendKg }));
    raw = inRange(w).map((r) => ({ date: r.date, value: r.weight_kg }));
    goalValue = goal('weight');
  } else if (metric === 'waist') {
    line = inRange(m).flatMap((r) =>
      r.waist_navel_cm != null ? [{ date: r.date, value: r.waist_navel_cm }] : [],
    );
    goalValue = goal('waist');
    unit = 'cm';
    name = 'Waist';
  } else if (metric === 'bodyfat') {
    line = inRange(bodyFatSeries(m, profile?.height_cm ?? 0)).map((p) => ({
      date: p.date,
      value: p.pct,
    }));
    unit = '%';
    name = 'Body fat estimate';
  } else {
    line = inRange(liftSeries);
    name = `${byId.get(liftId ?? '')?.name ?? 'Lift'} estimated 1-rep max`;
  }
  const latest = line.at(-1)?.value ?? null;
  const firstShown = line[0]?.value ?? null;
  const change = latest != null && firstShown != null ? latest - firstShown : null;
  const label =
    latest != null
      ? `${name}: ${firstShown?.toFixed(decimals)} to ${latest.toFixed(decimals)} ${unit} over ${RANGE_WORDS[range]}${goalValue != null ? `, goal ${goalValue} ${unit}` : ''}${metric === 'bodyfat' ? `, estimate ${NAVY_ERROR_LABEL}` : ''}`
      : name;
  // Down is good for weight, waist and body fat; up is good for strength (no red either way).
  const good = change != null && (metric === 'strength' ? change > 0 : change < 0);

  const sets = new Set(pics.map((p) => p.date)).size;
  const topLift = liftIds[0] ? byId.get(liftIds[0]) : undefined;
  const topLiftSeries = liftIds[0]
    ? bestE1rmByDate(lifts.find((l) => l.exerciseId === liftIds[0])?.sets ?? [])
    : [];

  return (
    <>
      <ScreenHeader
        title="Progress"
        eyebrow={schedule ? `Since ${dateOnly(schedule.start_date)}` : undefined}
        action={
          <Link className="food-add progress-measure" to="/progress/measure">
            <Plus size={16} aria-hidden="true" /> Measure
          </Link>
        }
      />
      <div className="progress">
        <div className="segmented" role="radiogroup" aria-label="Show">
          {METRICS.map((x) => (
            <button
              key={x.value}
              type="button"
              role="radio"
              aria-checked={metric === x.value}
              onClick={() => setMetric(x.value)}
            >
              {x.label}
            </button>
          ))}
        </div>

        <div className="chip-row" role="radiogroup" aria-label="Range">
          {RANGES.map((r) => (
            <button
              key={r.value}
              type="button"
              role="radio"
              className="chip"
              aria-checked={range === r.value}
              onClick={() => setRange(r.value)}
            >
              {r.label}
            </button>
          ))}
        </div>

        <section className="list-card progress-chart" aria-label={name}>
          {metric === 'strength' && liftIds.length ? (
            <div className="chip-row" role="radiogroup" aria-label="Lift">
              {liftIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  className="chip"
                  aria-checked={liftId === id}
                  onClick={() => setLift(id)}
                >
                  {byId.get(id)?.name ?? id}
                </button>
              ))}
            </div>
          ) : null}
          {latest != null ? (
            <>
              <div className="progress-chart__head">
                <p className="progress-chart__value">
                  {metric === 'strength' || metric === 'bodyfat' ? '≈ ' : ''}
                  {latest.toFixed(decimals)} {unit}
                </p>
                {change != null && line.length > 1 ? (
                  <p className={`progress-chart__change${good ? ' tone-good' : ''}`}>
                    <ChangeText change={change} unit={unit} />
                  </p>
                ) : null}
              </div>
              <TrendChart
                label={label}
                raw={raw}
                line={line}
                goal={goalValue}
                unit={unit}
                decimals={decimals}
              />
              <ul className="progress-legend" aria-hidden="true">
                <li className="progress-legend__trend">
                  {metric === 'weight' ? 'Trend' : metric === 'strength' ? 'Best set' : name}
                </li>
                {metric === 'weight' ? <li className="progress-legend__daily">Daily</li> : null}
                {goalValue != null ? (
                  <li className="progress-legend__goal">
                    Goal {goalValue} {unit}
                  </li>
                ) : null}
              </ul>
            </>
          ) : (
            <p className="empty">
              {metric === 'strength'
                ? 'Log a few workouts and your strongest lifts show up here.'
                : metric === 'weight'
                  ? 'Weigh in to start your trend.'
                  : metric === 'bodyfat' && !profile?.height_cm
                    ? 'Add your height on the Me tab to estimate body fat.'
                    : 'Add a measurement with waist and neck to see this.'}
            </p>
          )}
          {metric === 'bodyfat' ? (
            <p className="muted-note">
              US Navy tape estimate {NAVY_ERROR_LABEL}. Use the trend, not the number.
            </p>
          ) : null}
          {metric === 'weight' ? (
            <button
              type="button"
              className="text-btn progress-weigh"
              onClick={() => setWeighing(true)}
            >
              Weigh in
            </button>
          ) : null}
        </section>

        <section className="progress-grid" aria-label="Measurements">
          {SITES.filter((s) => s.key !== 'hips_cm' || m.some((r) => r.hips_cm != null)).map((s) => {
            const c = measurementChange(m, s.key);
            return (
              <div key={s.key} className="stat-tile">
                <span className="stat-tile__label">{s.short}</span>
                <span className="stat-tile__value">{c ? `${c.latest.toFixed(1)} cm` : '—'}</span>
                <span
                  className={`progress-grid__change${c && isGoodChange(s.key, c.change) ? ' tone-good' : ''}`}
                >
                  {c ? <ChangeText change={c.change} unit="cm" /> : 'Not yet'}
                </span>
              </div>
            );
          })}
          {topLift && topLiftSeries.length ? (
            <div className="stat-tile">
              <span className="stat-tile__label">{topLift.name} 1RM</span>
              <span className="stat-tile__value">
                ≈ {Math.round(topLiftSeries.at(-1)?.e1rm ?? 0)} kg
              </span>
              <span
                className={`progress-grid__change${(topLiftSeries.at(-1)?.e1rm ?? 0) > (topLiftSeries[0]?.e1rm ?? 0) ? ' tone-good' : ''}`}
              >
                <ChangeText
                  change={(topLiftSeries.at(-1)?.e1rm ?? 0) - (topLiftSeries[0]?.e1rm ?? 0)}
                  unit="kg"
                />
              </span>
            </div>
          ) : null}
        </section>

        <Link className="list-card progress-photos" to="/progress/photos">
          <span className="list-row__main">
            <span className="list-row__title">Progress photos</span>
            <span className="list-row__sub">Front · side · back, every 2 weeks</span>
          </span>
          <span className="list-row__value tone-accent">
            {sets ? `${sets} ${sets === 1 ? 'set' : 'sets'}` : 'None yet'}
          </span>
        </Link>
      </div>
      {weighing ? <WeighInSheet onClose={() => setWeighing(false)} /> : null}
    </>
  );
}
