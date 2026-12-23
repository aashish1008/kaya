import { daysBetween, type LocalDate } from '../domain/localDate';
import { downsample } from '../domain/trend';
import './trendChart.css';

export type ChartPoint = { date: LocalDate; value: number };

type Props = {
  /** Accessible summary, e.g. "Weight trend: 80.0 to 78.4 kg over 4 weeks, goal 74 kg". */
  label: string;
  /** Daily readings, drawn as faint dots. */
  raw?: readonly ChartPoint[];
  /** The line people should read (EWMA trend, or the readings themselves). */
  line: readonly ChartPoint[];
  goal?: number | null;
};

const W = 320;
const H = 150;
const PAD = 10;

/**
 * Hand-rolled SVG chart (RELIABILITY: ≤ 365 points): raw dots, trend line, dashed goal line.
 * Dates are spaced by real days, so gaps in logging show as gaps.
 */
export function TrendChart({ label, raw = [], line, goal = null }: Props) {
  const pts = downsample(line);
  const dots = downsample(raw);
  const all = [...pts, ...dots];
  if (!all.length) return null;
  const dates = all.map((p) => p.date).sort();
  const first = dates[0] as LocalDate;
  const span = Math.max(1, daysBetween(first, dates[dates.length - 1] as LocalDate));
  const values = [...all.map((p) => p.value), ...(goal != null ? [goal] : [])];
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (max - min < 1) {
    min -= 0.5;
    max += 0.5;
  }
  const x = (d: LocalDate) => PAD + (daysBetween(first, d) / span) * (W - 2 * PAD);
  const y = (v: number) => H - PAD - ((v - min) / (max - min)) * (H - 2 * PAD);
  const path = pts
    .map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`)
    .join('');

  return (
    <svg className="trend-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {goal != null ? (
        <line
          className="trend-chart__goal"
          x1={PAD}
          x2={W - PAD}
          y1={y(goal)}
          y2={y(goal)}
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
      {dots.map((p) => (
        <circle key={p.date} className="trend-chart__dot" cx={x(p.date)} cy={y(p.value)} r="2" />
      ))}
      {pts.length > 1 ? (
        <path className="trend-chart__line" d={path} vectorEffect="non-scaling-stroke" />
      ) : pts[0] ? (
        <circle className="trend-chart__point" cx={x(pts[0].date)} cy={y(pts[0].value)} r="4" />
      ) : null}
    </svg>
  );
}
