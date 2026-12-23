import type { Recommendation } from '../../domain/checkin';
import { kcalText } from '../food/foodNav';

/** Short headline for each §6 outcome (CheckIn.dc.html "Eat 150 kcal less"). */
export function recommendationTitle(r: Recommendation): string {
  switch (r.kind) {
    case 'log_more':
      return 'Log more first';
    case 'increase':
      return `Eat ${kcalText(r.kcalDelta)} kcal more`;
    case 'decrease':
      return `Eat ${kcalText(-r.kcalDelta)} kcal less`;
    case 'add_activity':
      return r.stepsDelta > 0
        ? `Add ${kcalText(r.stepsDelta)} steps a day`
        : 'Add one 30-minute walk a week';
    case 'recomposition':
      return 'Recomposition: no change';
    case 'keep':
      return 'Keep your targets';
  }
}

export const arrow = (n: number) => (n < 0 ? '▼' : n > 0 ? '▲' : '±');

/** "2,000 → 1,850" when it changed, else "2,000". */
export const change = (before: number, after: number, unit = '') =>
  before === after
    ? `${kcalText(after)}${unit}`
    : `${kcalText(before)}${unit} → ${kcalText(after)}${unit}`;

export const EVENT_CHIPS = [
  { kind: 'creatine_start', label: 'Started creatine' },
  { kind: 'illness', label: 'Been ill' },
  { kind: 'high_sodium', label: 'Very salty food' },
] as const;
