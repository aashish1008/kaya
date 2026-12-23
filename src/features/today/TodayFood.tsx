import { Link } from 'react-router';
import type { Nutrients } from '../../domain/nutrition';
import { kcalText } from '../food/foodNav';

const MACROS = [
  { key: 'protein_g', target: 'protein_g', label: 'Protein', color: 'var(--protein)' },
  { key: 'carbs_g', target: 'carbs_g', label: 'Carbs', color: 'var(--carbs)' },
  { key: 'fat_g', target: 'fat_g', label: 'Fat', color: 'var(--fat)' },
] as const;

const R = 48;
const C = 2 * Math.PI * R;

/** Calories ring and macro bars (Main.dc.html). Over target is shown neutrally, never in red. */
export function TodayFood({
  eaten,
  targets,
}: {
  eaten: Nutrients;
  targets: { kcal: number; protein_g: number; carbs_g: number; fat_g: number } | null;
}) {
  const target = targets?.kcal ?? null;
  const left = target != null ? target - eaten.kcal : null;
  const frac = target ? Math.min(1, eaten.kcal / target) : 0;
  const label =
    target == null
      ? `${kcalText(eaten.kcal)} kcal eaten`
      : `${kcalText(eaten.kcal)} of ${kcalText(target)} kcal eaten, ${
          (left ?? 0) >= 0 ? `${kcalText(left ?? 0)} left` : `${kcalText(-(left ?? 0))} over`
        }`;
  return (
    <section className="today-food" aria-label="Food today">
      <Link to="/food" className="today-food__ring" aria-label={`Food: ${label}`}>
        <svg width="112" height="112" viewBox="0 0 112 112" role="img" aria-label={label}>
          <circle cx="56" cy="56" r={R} fill="none" stroke="var(--track)" strokeWidth="10" />
          <circle
            cx="56"
            cy="56"
            r={R}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${frac * C} ${C}`}
            transform="rotate(-90 56 56)"
          />
          <text x="56" y="54" textAnchor="middle" className="today-food__num">
            {kcalText(Math.abs(left ?? eaten.kcal))}
          </text>
          <text x="56" y="72" textAnchor="middle" className="today-food__unit">
            {left == null ? 'kcal eaten' : left >= 0 ? 'kcal left' : 'kcal over'}
          </text>
        </svg>
      </Link>
      <div className="today-food__macros">
        {MACROS.map((m) => {
          const have = Math.round(eaten[m.key]);
          const aim = targets?.[m.target] ?? null;
          const pct = aim ? Math.min(100, (have / aim) * 100) : 0;
          return (
            <div key={m.key} className="today-macro">
              <div className="today-macro__head">
                <span className="today-macro__name">{m.label}</span>
                <span className="today-macro__value">
                  {have}
                  {aim != null ? `/${aim}` : ''} g
                </span>
              </div>
              <span className="today-macro__bar" aria-hidden="true">
                <span style={{ width: `${pct}%`, background: m.color }} />
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
