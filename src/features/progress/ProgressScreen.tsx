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
import { bestE1rmByDate, bodyFatSeries, measurementChange, topLifts } from '../../domain/body';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { weightGoalEta } from '../../domain/goals';
import {
  defaultGrouping,
  groupPoints,
  rangeFrom,
  summarize,
  type DateRange,
  type Grouping,
  type Period,
} from '../../domain/progressSeries';
import { NAVY_ERROR_LABEL } from '../../domain/constants';
import { addDays, formatShortDate, isLocalDate, type LocalDate } from '../../domain/localDate';
import { trendSeries } from '../../domain/trend';
import { WeighInSheet } from './WeighInSheet';
import { dateOnly, HOW_TO_READ, isGoodChange, periodWords, SITES } from './progressText';
import '../../components/screen.css';
import './progress.css';

type Metric = 'weight' | 'waist' | 'bodyfat' | 'strength';
const METRICS: { value: Metric; label: string }[] = [
  { value: 'weight', label: 'Weight' },
  { value: 'waist', label: 'Waist' },
  { value: 'bodyfat', label: 'Body fat' },
  { value: 'strength', label: 'Strength' },
];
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
const ddmm = (d: LocalDate) => formatShortDate(d).slice(0, 5);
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
    readings = inRange(w).map((r) => ({ date: r.date, value: r.weight_kg }));
    goalValue = goal('weight');
  } else if (metric === 'waist') {
    readings = inRange(m).flatMap((r) =>
      r.waist_navel_cm != null ? [{ date: r.date, value: r.waist_navel_cm }] : [],
    );
    goalValue = goal('waist');
    unit = 'cm';
    name = 'Waist';
    countWord = 'measurement';
  } else if (metric === 'bodyfat') {
    readings = inRange(bodyFatSeries(m, profile?.height_cm ?? 0)).map((p) => ({
      date: p.date,
      value: p.pct,
    }));
    unit = '%';
    name = 'Body fat estimate';
    countWord = 'measurement';
  } else {
    readings = inRange(liftSeries);
    name = `${byId.get(liftId ?? '')?.name ?? 'Lift'} estimated 1-rep max`;
    countWord = 'workout';
  }
  const trendAt = (d: LocalDate) => trend.find((p) => p.date === d)?.value ?? null;
  const buckets = groupPoints(readings, g, metric === 'strength' ? 'max' : 'mean', from);
  const marks = buckets.map((b) => ({ date: b.date, value: b.value }));
  const dayWeight = metric === 'weight' && g === 'day';
  const line = dayWeight ? trend : marks;
  const selIndex = (() => {
    const i = selDate ? buckets.findIndex((b) => b.date === selDate) : -1;
    return i >= 0 ? i : buckets.length - 1;
  })();
  const fmt = (v: number) => v.toFixed(decimals);
  const describe = (i: number) => {
    const b = buckets[i];
    if (!b) return '';
    const count = `${b.n} ${countWord}${b.n === 1 ? '' : 's'}`;
    const word = metric === 'strength' ? 'best' : 'average';
    if (g === 'day') {
      const tr = dayWeight ? trendAt(b.date) : null;
      return dayWeight
        ? `${ddmm(b.date)} · weighed ${fmt(b.value)} kg${tr != null ? ` · trend ${fmt(tr)} kg` : ''}`
        : `${ddmm(b.date)} · ${metric === 'strength' || metric === 'bodyfat' ? '≈ ' : ''}${fmt(b.value)} ${unit}`;
    }
    const when = g === 'week' ? `Week of ${ddmm(b.start)}` : monthText(b.start);
    return `${when} · ${word} ${metric === 'bodyfat' || metric === 'strength' ? '≈ ' : ''}${fmt(b.value)} ${unit} · ${count}`;
  };

  // The summary does not depend on grouping: trend (weight) or readings, first to last in range.
  const summary = summarize(
    dayWeight || metric === 'weight'
      ? readings.flatMap((r) => {
          const v = trendAt(r.date);
          return v != null ? [{ date: r.date, value: v }] : [];
        })
      : readings,
  );
  // A range that starts well before the first reading would overstate the period.
  const words =
    summary && (!from || summary.first > addDays(from, 7))
      ? `since ${ddmm(summary.first)}`
      : periodWords(period, from, to);
  const summaryText = (() => {
    if (!summary) return 'Not enough readings in this range yet.';
    const c = summary.change;
    const size = Math.abs(c);
    const dir = Math.round(size * 10 ** decimals) === 0 ? 'No change' : c < 0 ? 'Down' : 'Up';
    const amount = dir === 'No change' ? '' : ` ${fmt(size)} ${unit}`;
    if (metric === 'weight') {
      return `${dir}${amount} ${words}${summary.perWeek != null && dir !== 'No change' ? ` · about ${Math.abs(summary.perWeek).toFixed(1)} kg a week` : ''}`;
    }
    if (metric === 'bodyfat') return `${dir}${amount} ${words} (estimate)`;
    if (metric === 'strength') return `${dir}${amount} ${words} (best estimated 1-rep max)`;
    return `${dir}${amount} ${words}`;
  })();
  // Down is good for weight, waist and body fat; up is good for strength (no red either way).
  const good = summary != null && (metric === 'strength' ? summary.change > 0 : summary.change < 0);
  const latestTrend = trend.at(-1)?.value ?? null;
  const etaText = (() => {
    if (metric !== 'weight' || goalValue == null || latestTrend == null) return null;
    const eta = weightGoalEta(latestTrend, goalValue, t);
    if (!eta.ok) return `Goal ${goalValue} kg · reached`;
    const { minWeeks, maxWeeks } = eta.value;
    return `Goal ${goalValue} kg · about ${minWeeks === maxWeeks ? minWeeks : `${minWeeks}–${maxWeeks}`} weeks at a steady pace`;
  })();
  const latest = dayWeight ? latestTrend : (buckets.at(-1)?.value ?? null);
  const caption = dayWeight
    ? 'Trend weight (smoothed)'
    : g === 'day'
      ? 'Latest'
      : `${metric === 'strength' ? 'Best' : 'Average'}, latest ${g}`;
  const label = `${name}: ${summaryText}${goalValue != null ? `, goal ${goalValue} ${unit}` : ''}${metric === 'bodyfat' ? `, estimate ${NAVY_ERROR_LABEL}` : ''}`;
  const customLabel = custom ? `${ddmm(custom.from)}–${ddmm(custom.to)}` : 'Custom';
  const draftOk =
    isLocalDate(draft.from) && isLocalDate(draft.to) && draft.from <= draft.to && draft.to <= t;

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
          {PERIODS.map((r) => (
            <button
              key={r.value}
              type="button"
              role="radio"
              className="chip"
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
          <button
            type="button"
            role="radio"
            className="chip"
            aria-checked={period === 'custom'}
            onClick={() => {
              setDraft({ from: custom?.from ?? from ?? t, to: custom?.to ?? t });
              setCustomOpen(true);
            }}
          >
            {customLabel}
          </button>
        </div>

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
              <p className={`progress-summary${good ? ' tone-good' : ''}`}>{summaryText}</p>
              <div className="progress-chart__head">
                <p className="progress-chart__value">
                  {metric === 'strength' || metric === 'bodyfat' ? '≈ ' : ''}
                  {fmt(latest)} {unit}
                </p>
                <p className="progress-chart__caption">{caption}</p>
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
              />
              <p className="progress-readout" aria-live="polite">
                {describe(selIndex)}
              </p>
              {etaText ? <p className="muted-note">{etaText}</p> : null}
              <button
                type="button"
                className="text-btn progress-help"
                onClick={() => setHelpOpen(true)}
              >
                How to read this
              </button>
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
            <label className="field">
              <span className="field__label">To</span>
              <input
                className="field__input"
                type="date"
                max={t}
                value={draft.to}
                onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
              />
            </label>
          </div>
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
