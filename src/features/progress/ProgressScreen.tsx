import { ChangeText } from '../../components/ChangeText';
import { useToday } from '../../lib/useToday';
import { useState } from 'react';
import { CalendarRange, Info, Plus } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router';
import { ScreenHeader } from '../../components/ScreenHeader';
import { TrendChart, type ChartPoint } from '../../components/TrendChart';
import { useDb } from '../../db/DbContext';
import { measurements, photos, weights } from '../../db/repos/body';
import { activeGoals, currentSchedule, getProfile } from '../../db/repos/profile';
import { liftHistory } from '../../db/repos/training';
import { bestE1rmByDate, bodyFatSeries, measurementChange, topLifts } from '../../domain/body';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { weightGoalEta } from '../../domain/goals';
import {
  bucketEnd,
  defaultGrouping,
  goalOnChart,
  groupPoints,
  rangeFrom,
  summarize,
  type DateRange,
  type Grouping,
  type Period,
} from '../../domain/progressSeries';
import { NAVY_ERROR_LABEL } from '../../domain/constants';
import { isLocalDate, type LocalDate } from '../../domain/localDate';
import { trendSeries } from '../../domain/trend';
import { WeighInSheet } from './WeighInSheet';
import {
  dateOnly,
  HOW_TO_READ,
  isGoodChange,
  rangeWords,
  shortDate,
  SITES,
  summaryText,
} from './progressText';
import '../../components/screen.css';
import './progress.css';

type Metric = 'weight' | 'waist' | 'bodyfat' | 'strength';
const METRICS: { value: Metric; label: string }[] = [
  { value: 'weight', label: 'Weight' },
  { value: 'waist', label: 'Waist' },
  { value: 'bodyfat', label: 'Body fat' },
  { value: 'strength', label: 'Strength' },
];
const READOUT_ID = 'progress-readout';
const PERIODS: { value: Exclude<Period, 'custom'>; label: string }[] = [
  { value: '1m', label: '1M' },
  { value: '3m', label: '3M' },
  { value: '6m', label: '6M' },
  { value: '1y', label: '1Y' },
  { value: 'all', label: 'All' },
];
const GROUPINGS: { value: Grouping; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' });
const monthText = (d: LocalDate) => MONTH.format(new Date(`${d}T12:00:00`));

/** Progress tab (Progress.dc.html): trends, the measurement grid and photos. */
export function ProgressScreen() {
  const db = useDb();
  const t = useToday();
  const [metric, setMetric] = useState<Metric>('weight');
  const [period, setPeriod] = useState<Period>('3m');
  const [custom, setCustom] = useState<DateRange | undefined>(undefined);
  const [grouping, setGrouping] = useState<Grouping | null>(null);
  // The selected point, by its date, so it survives re-renders; null = the latest.
  const [selDate, setSelDate] = useState<LocalDate | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [draft, setDraft] = useState({ from: '', to: '' });
  const [helpOpen, setHelpOpen] = useState(false);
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

  const { from, to } = rangeFrom(period, t, custom);
  const inRange = <T extends { date: LocalDate }>(rows: readonly T[]) =>
    rows.filter((r) => (!from || r.date >= from) && r.date <= to);
  const g = grouping ?? defaultGrouping(period, custom);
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

  let readings: ChartPoint[];
  let trend: ChartPoint[] = [];
  // Today's trend, whatever range is shown (the goal estimate counts from today).
  let todayTrend: number | null = null;
  // Any readings at all, in or out of the range (first-time text vs "try a longer range").
  let anyData: boolean;
  let firstEver: LocalDate | null = null;
  let goalValue: number | null = null;
  let unit = 'kg';
  let name = 'Weight trend';
  let countWord = 'weigh\u2011in';
  // Body fat is an estimate ± 3–4 %: a decimal would suggest precision it doesn't have.
  const decimals = metric === 'bodyfat' ? 0 : 1;
  if (metric === 'weight') {
    const series = trendSeries(
      w.map((r) => ({ date: r.date, weightKg: r.weight_kg })),
      t,
    );
    trend = inRange(series).map((p) => ({ date: p.date, value: p.trendKg }));
    todayTrend = series.at(-1)?.trendKg ?? null;
    readings = inRange(w).map((r) => ({ date: r.date, value: r.weight_kg }));
    anyData = w.length > 0;
    firstEver = w[0]?.date ?? null;
    goalValue = goal('weight');
  } else if (metric === 'waist') {
    const all = m.flatMap((r) =>
      r.waist_navel_cm != null ? [{ date: r.date, value: r.waist_navel_cm }] : [],
    );
    readings = inRange(all);
    anyData = all.length > 0;
    firstEver = all[0]?.date ?? null;
    goalValue = goal('waist');
    unit = 'cm';
    name = 'Waist';
    countWord = 'measurement';
  } else if (metric === 'bodyfat') {
    const all = bodyFatSeries(m, profile?.height_cm ?? 0).map((p) => ({
      date: p.date,
      value: p.pct,
    }));
    readings = inRange(all);
    anyData = all.length > 0;
    firstEver = all[0]?.date ?? null;
    unit = '%';
    name = 'Body fat estimate';
    countWord = 'measurement';
  } else {
    readings = inRange(liftSeries);
    anyData = liftSeries.length > 0;
    firstEver = liftSeries[0]?.date ?? null;
    name = `${byId.get(liftId ?? '')?.name ?? 'Lift'} estimated 1-rep max`;
    countWord = 'workout';
  }
  const trendBy = new Map(trend.map((p) => [p.date, p.value]));
  const trendAt = (d: LocalDate) => trendBy.get(d) ?? null;
  const buckets = groupPoints(readings, g, metric === 'strength' ? 'max' : 'mean', from);
  const marks = buckets.map((b) => ({ date: b.date, value: b.value }));
  const dayWeight = metric === 'weight' && g === 'day';
  const line = dayWeight ? trend : marks;
  const selIndex = (() => {
    const i = selDate ? buckets.findIndex((b) => b.date === selDate) : -1;
    return i >= 0 ? i : buckets.length - 1;
  })();
  const fmt = (v: number) => v.toFixed(decimals);
  const approx = metric === 'strength' || metric === 'bodyfat' ? '≈ ' : '';
  const sd = (d: LocalDate) => shortDate(d, t);
  // A week or month that runs past the end of the range (today) is not over yet.
  const soFar = (start: LocalDate) => (g !== 'day' && bucketEnd(start, g) > to ? ' (so far)' : '');
  const describe = (i: number) => {
    const b = buckets[i];
    if (!b) return '';
    if (g === 'day') {
      const tr = dayWeight ? trendAt(b.date) : null;
      return dayWeight
        ? `${sd(b.date)} · weighed ${fmt(b.value)} kg${tr != null ? ` · trend ${fmt(tr)} kg` : ''}`
        : `${sd(b.date)} · ${approx}${fmt(b.value)} ${unit}`;
    }
    const when = `${g === 'week' ? `Week of ${sd(b.start)}` : monthText(b.start)}${soFar(b.start)}`;
    const word =
      metric === 'strength'
        ? 'best'
        : b.n === 1
          ? metric === 'weight'
            ? 'weighed'
            : 'measured'
          : 'average';
    return `${when} · ${word} ${approx}${fmt(b.value)} ${unit} · ${b.n} ${countWord}${b.n === 1 ? '' : 's'}`;
  };

  // The summary does not depend on grouping: trend (weight) or readings, first to last in range.
  const summary = summarize(
    metric === 'weight'
      ? readings.flatMap((r) => {
          const v = trendAt(r.date);
          return v != null ? [{ date: r.date, value: v }] : [];
        })
      : readings,
  );
  const sentence = summary
    ? summaryText({
        metric,
        a: summary.firstValue,
        b: summary.lastValue,
        perWeek: summary.perWeek,
        words: rangeWords({ period, from, to, today: t, first: summary.first, last: summary.last }),
      })
    : null;
  const empty = readings.length === 0;
  const emptyText =
    anyData && empty
      ? `No readings ${from ? `between ${sd(from)} and ${sd(to)}` : `up to ${sd(to)}`}. Try a longer range.`
      : null;
  const etaText = (() => {
    if (metric !== 'weight' || goalValue == null || todayTrend == null) return null;
    const eta = weightGoalEta(todayTrend, goalValue, t);
    if (!eta.ok) return `Goal ${goalValue} kg · reached`;
    const { minWeeks, maxWeeks } = eta.value;
    const weeks = minWeeks === maxWeeks ? `${minWeeks}` : `${minWeeks}–${maxWeeks}`;
    return `Goal ${goalValue} kg · about ${weeks} week${maxWeeks === 1 ? '' : 's'} at 0.5–0.75 % a week`;
  })();
  // A goal far from the readings is named under the chart instead of drawn (weight has its ETA).
  const chartValues = [...readings, ...(dayWeight ? trend : [])].map((p) => p.value);
  const goalOffText =
    metric !== 'weight' && goalValue != null && !goalOnChart(goalValue, chartValues)
      ? `Goal ${goalValue} ${unit} · ${goalValue < Math.min(...chartValues) ? 'below' : 'above'} this chart`
      : null;
  // Weight: the big number is always today's trend; others: the latest point.
  const lastBucket = buckets.at(-1);
  const latest = metric === 'weight' ? todayTrend : (lastBucket?.value ?? null);
  const caption =
    metric === 'weight'
      ? 'Trend weight (smoothed)'
      : !lastBucket
        ? ''
        : g === 'day'
          ? `Latest, ${sd(lastBucket.start)}`
          : `${metric === 'strength' ? 'Best' : lastBucket.n === 1 ? 'Measured' : 'Average'}, ${g === 'week' ? `week of ${sd(lastBucket.start)}` : monthText(lastBucket.start)}${soFar(lastBucket.start)}`;
  const label = `${name}: ${sentence?.text ?? 'not enough readings'}${goalValue != null ? `, goal ${goalValue} ${unit}` : ''}${metric === 'bodyfat' ? `, estimate ${NAVY_ERROR_LABEL}` : ''}`;
  const draftWrongWay = isLocalDate(draft.from) && isLocalDate(draft.to) && draft.from > draft.to;
  const draftOk =
    isLocalDate(draft.from) && isLocalDate(draft.to) && draft.from <= draft.to && draft.to <= t;
  const pickMetric = (x: Metric) => {
    setMetric(x);
    setSelDate(null);
  };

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
              onClick={() => pickMetric(x.value)}
            >
              {x.label}
            </button>
          ))}
        </div>

        <div className="segmented progress-range" role="radiogroup" aria-label="Range">
          {PERIODS.map((r) => (
            <button
              key={r.value}
              type="button"
              role="radio"
              aria-checked={period === r.value}
              onClick={() => {
                setPeriod(r.value);
                setGrouping(null);
                setSelDate(null);
              }}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="progress-controls">
          <div className="segmented progress-group" role="radiogroup" aria-label="Group by">
            {GROUPINGS.map((x) => (
              <button
                key={x.value}
                type="button"
                role="radio"
                aria-checked={g === x.value}
                onClick={() => {
                  setGrouping(x.value);
                  setSelDate(null);
                }}
              >
                {x.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`icon-btn progress-custom-btn${period === 'custom' ? ' is-on' : ''}`}
            aria-label="Custom range"
            aria-pressed={period === 'custom'}
            onClick={() => {
              setDraft({ from: custom?.from ?? from ?? firstEver ?? t, to: custom?.to ?? t });
              setCustomOpen(true);
            }}
          >
            <CalendarRange size={20} aria-hidden="true" />
          </button>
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
                  onClick={() => {
                    setLift(id);
                    setSelDate(null);
                  }}
                >
                  {byId.get(id)?.name ?? id}
                </button>
              ))}
            </div>
          ) : null}
          {emptyText ? (
            <p className="empty">{emptyText}</p>
          ) : latest != null && !empty ? (
            <>
              <p className={`progress-summary${sentence?.good ? ' tone-good' : ''}`}>
                {sentence?.text ?? 'Not enough readings in this range yet.'}
              </p>
              <div className="progress-chart__head">
                <div>
                  <p className="progress-chart__value">
                    {approx}
                    {fmt(latest)} {unit}
                  </p>
                  <p className="progress-chart__caption">{caption}</p>
                </div>
                <button type="button" className="progress-help" onClick={() => setHelpOpen(true)}>
                  <Info size={16} aria-hidden="true" />
                  How to read this
                </button>
              </div>
              <TrendChart
                label={label}
                raw={dayWeight ? readings : []}
                line={line}
                points={marks}
                goal={goalValue}
                unit={unit}
                decimals={decimals}
                selected={selIndex}
                onSelect={(i) => setSelDate(buckets[i]?.date ?? null)}
                describe={describe}
                describedBy={READOUT_ID}
                xLabel={g === 'month' ? monthText : (d) => sd(d)}
              />
              {dayWeight ? (
                <ul className="progress-legend" aria-hidden="true">
                  <li className="progress-legend__trend">Trend</li>
                  <li className="progress-legend__daily">Weigh-ins</li>
                  {goalValue != null && goalOnChart(goalValue, chartValues) ? (
                    <li className="progress-legend__goal">Goal</li>
                  ) : null}
                </ul>
              ) : null}
              <p id={READOUT_ID} className="progress-readout" aria-live="polite">
                {describe(selIndex)}
              </p>
              {etaText ? <p className="muted-note">{etaText}</p> : null}
              {goalOffText ? <p className="muted-note">{goalOffText}</p> : null}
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
              className="btn-sm btn-sm--accent progress-weigh"
              onClick={() => setWeighing(true)}
            >
              <Plus size={16} aria-hidden="true" /> Weigh in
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
      {customOpen ? (
        <ConfirmSheet
          title="Custom range"
          message="Show your progress between two dates."
          confirmLabel="Apply"
          confirmDisabled={!draftOk}
          onCancel={() => setCustomOpen(false)}
          onConfirm={() => {
            if (!draftOk) return;
            const range = { from: draft.from as LocalDate, to: draft.to as LocalDate };
            setCustom(range);
            setPeriod('custom');
            setGrouping(null);
            setSelDate(null);
            setCustomOpen(false);
          }}
        >
          <div className="progress-custom">
            <label className="field">
              <span className="field__label">From</span>
              <input
                className="field__input"
                type="date"
                max={t}
                value={draft.from}
                onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
              />
            </label>
            {isLocalDate(draft.from) ? (
              <p className="field__hint progress-custom__date">{dateOnly(draft.from)}</p>
            ) : null}
            <label className="field">
              <span className="field__label">To</span>
              <input
                className="field__input"
                type="date"
                min={isLocalDate(draft.from) ? draft.from : undefined}
                max={t}
                value={draft.to}
                onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
              />
            </label>
            {isLocalDate(draft.to) ? (
              <p className="field__hint progress-custom__date">{dateOnly(draft.to)}</p>
            ) : null}
          </div>
          {draftWrongWay ? (
            <p className="field__hint" role="status">
              From must be on or before To.
            </p>
          ) : null}
        </ConfirmSheet>
      ) : null}
      {helpOpen ? (
        <ConfirmSheet
          title="How to read this"
          message={HOW_TO_READ[metric]}
          confirmLabel="Got it"
          hideCancel
          onCancel={() => setHelpOpen(false)}
          onConfirm={() => setHelpOpen(false)}
        />
      ) : null}
    </>
  );
}
