import { useId, type KeyboardEvent, type PointerEvent } from 'react';
import { daysBetween, formatShortDate, type LocalDate } from '../domain/localDate';
import { downsample } from '../domain/trend';
import './trendChart.css';

export type ChartPoint = { date: LocalDate; value: number };

type Props = {
  /** Accessible name, e.g. "Weight trend: 80.0 to 78.4 kg over 3 months, goal 74 kg". */
  label: string;
  /** Daily readings, drawn as faint dots. */
  raw?: readonly ChartPoint[];
  /** The line people should read (EWMA trend, or weekly/monthly averages). */
  line: readonly ChartPoint[];
  /** Points that can be selected (weigh-in days, weeks, months); default: the line. */
  points?: readonly ChartPoint[];
  goal?: number | null;
  unit: string;
  decimals: number;
  selected?: number | null;
  onSelect?: (index: number) => void;
  /** Text for each point in the screen-reader list. */
  describe?: (index: number) => string;
};

const W = 320;
const H = 150;
const PAD = 10;

/**
 * Hand-rolled SVG chart (RELIABILITY: ≤ 365 points; v1.2.0 friendlier): filled area under the
 * line, faint daily dots, larger markers for selectable points, dashed goal line, first/last
 * date and low/high value labels. Dates are spaced by real days, so gaps show as gaps.
 */
export function TrendChart({
  label,
  raw = [],
  line,
  points,
  goal = null,
  unit,
  decimals,
  selected = null,
  onSelect,
  describe,
}: Props) {
  const listId = useId();
  const pts = downsample(line);
  const dots = downsample(raw);
  const marks = points ?? line;
  const all = [...pts, ...dots, ...marks];
  if (!all.length) return null;
  const dates = all.map((p) => p.date).sort();
  const first = dates[0] as LocalDate;
  const last = dates[dates.length - 1] as LocalDate;
  const span = Math.max(1, daysBetween(first, last));
  const dataMin = Math.min(...all.map((p) => p.value));
  const dataMax = Math.max(...all.map((p) => p.value));
  // A goal far from the readings would flatten the line: name it instead of drawing it.
  const reach = Math.max(dataMax - dataMin, 1);
  const goalDrawn = goal != null && goal >= dataMin - reach && goal <= dataMax + reach;
  const goalSide = goal == null || goalDrawn ? '' : goal < dataMin ? ' · below' : ' · above';
  const values = [...all.map((p) => p.value), ...(goalDrawn && goal != null ? [goal] : [])];
  let min = Math.min(...values);
  let max = Math.max(...values);
  const lo = min;
  const hi = max;
  if (max - min < 1) {
    min -= 0.5;
    max += 0.5;
  }
  const x = (d: LocalDate) => PAD + (daysBetween(first, d) / span) * (W - 2 * PAD);
  const y = (v: number) => H - PAD - ((v - min) / (max - min)) * (H - 2 * PAD);
  const path = pts
    .map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`)
    .join('');
  const firstPt = pts[0];
  const lastPt = pts[pts.length - 1];
  const area =
    pts.length > 1 && firstPt && lastPt
      ? `${path}L${x(lastPt.date).toFixed(1)},${H - PAD}L${x(firstPt.date).toFixed(1)},${H - PAD}Z`
      : null;
  const fmt = (v: number) => v.toFixed(decimals);
  const sel = selected != null ? marks[selected] : undefined;

  const select = (i: number) => {
    if (!onSelect || !marks.length) return;
    onSelect(Math.max(0, Math.min(marks.length - 1, i)));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const at = selected ?? marks.length - 1;
    select(at + (e.key === 'ArrowRight' ? 1 : -1));
  };
  // Tap or drag: the point nearest the finger along the time axis.
  const onPointer = (e: PointerEvent<SVGSVGElement>) => {
    if (!onSelect || (e.type === 'pointermove' && e.buttons === 0)) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const vx = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    let bestGap = Infinity;
    marks.forEach((m, i) => {
      const gap = Math.abs(x(m.date) - vx);
      if (gap < bestGap) {
        best = i;
        bestGap = gap;
      }
    });
    select(best);
  };

  return (
    <div
      className="trend-chart-wrap"
      role="group"
      aria-label={label}
      aria-describedby={listId}
      tabIndex={onSelect ? 0 : undefined}
      onKeyDown={onSelect ? onKey : undefined}
    >
      <div className="trend-chart__y" aria-hidden="true">
        <span>{fmt(hi)}</span>
        <span>{fmt(lo)}</span>
      </div>
      <svg
        className="trend-chart"
        viewBox={`0 0 ${W} ${H}`}
        aria-hidden="true"
        onPointerDown={onPointer}
        onPointerMove={onPointer}
      >
        {area ? <path className="trend-chart__area" d={area} /> : null}
        {goalDrawn && goal != null ? (
          <line
            className="trend-chart__goal"
            x1={PAD}
            x2={W - PAD}
            y1={y(goal)}
            y2={y(goal)}
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        {sel ? (
          <line
            className="trend-chart__guide"
            x1={x(sel.date)}
            x2={x(sel.date)}
            y1={PAD}
            y2={H - PAD}
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        {dots.map((p) => (
          <circle
            key={`d${p.date}`}
            className="trend-chart__dot"
            cx={x(p.date)}
            cy={y(p.value)}
            r="2"
          />
        ))}
        {pts.length > 1 ? (
          <path className="trend-chart__line" d={path} vectorEffect="non-scaling-stroke" />
        ) : null}
        {marks.map((p, i) => (
          <circle
            key={`m${p.date}`}
            className={`trend-chart__marker${i === selected ? ' trend-chart__marker--on' : ''}`}
            cx={x(p.date)}
            cy={y(p.value)}
            r={i === selected ? 6 : points ? 4 : pts.length > 1 ? 0 : 4}
            onClick={() => select(i)}
          />
        ))}
      </svg>
      <div className="trend-chart__x" aria-hidden="true">
        <span>{formatShortDate(first).slice(0, 5)}</span>
        {goal != null ? (
          <span className="trend-chart__goal-label">
            Goal {goal} {unit}
            {goalSide}
          </span>
        ) : null}
        <span>{formatShortDate(last).slice(0, 5)}</span>
      </div>
      <ul id={listId} className="visually-hidden">
        {marks.map((p, i) => (
          <li key={`l${p.date}`}>
            {describe ? describe(i) : `${formatShortDate(p.date)}: ${fmt(p.value)} ${unit}`}
          </li>
        ))}
      </ul>
    </div>
  );
}
