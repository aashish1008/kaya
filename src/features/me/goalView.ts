import type { Goal } from '../../db/schema';
import { NAVY_ERROR_LABEL, GOAL_RATES_PCT } from '../../domain/constants';
import { bodyFatGoalEta, goalProgress, weightGoalEta } from '../../domain/goals';
import type { LocalDate } from '../../domain/localDate';
import { e1rmEpley } from '../../domain/progression';

export type GoalNow = {
  /** Trend weight today, kg. */
  trendKg: number | null;
  waistCm: number | null;
  bodyFatPct: number | null;
  /** Best estimated 1RM per exercise id. */
  e1rm: ReadonlyMap<string, number>;
  heightCm: number;
};

export type GoalView = {
  name: string;
  /** Right-hand text: an ETA range, "x to go" or "Reached". */
  eta: string;
  reached: boolean;
  sub: string;
  progress: number;
  unit: string;
};

const r1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
const weeks = (min: number, max: number) => (min === max ? `${min} weeks` : `${min}–${max} weeks`);

/**
 * One goal as Goals.dc.html shows it. ETAs only where ALGORITHMS §9 has a formula (weight,
 * body fat), always as a range of weeks, never a date. Waist and strength show what is left.
 */
export function goalView(goal: Goal, now: GoalNow, today: LocalDate): GoalView {
  const t = goal.target_value;
  switch (goal.kind) {
    case 'weight': {
      const cur = now.trendKg;
      const eta = cur != null ? weightGoalEta(cur, t, today) : null;
      const reached = cur != null && cur <= t;
      const [slow, fast] = GOAL_RATES_PCT;
      const rate =
        cur != null ? ` · lose ${r1((cur * slow) / 100)}–${r1((cur * fast) / 100)} kg a week` : '';
      return {
        name: `Reach ${t} kg`,
        eta: reached
          ? 'Reached'
          : eta?.ok
            ? weeks(eta.value.minWeeks, eta.value.maxWeeks)
            : 'Weigh in',
        reached,
        sub: `${r1(goal.start_value)} → ${cur != null ? r1(cur) : '–'} kg${reached ? '' : rate}`,
        progress: cur != null ? goalProgress(goal.start_value, cur, t) : 0,
        unit: 'kg',
      };
    }
    case 'waist': {
      const cur = now.waistCm;
      const reached = cur != null && cur <= t;
      const whtr =
        now.heightCm > 0 && t / now.heightCm < 0.5 ? ' · keeps waist-to-height under 0.5' : '';
      return {
        name: `Waist under ${t} cm`,
        eta: reached ? 'Reached' : cur != null ? `${r1(cur - t)} cm to go` : 'Measure',
        reached,
        sub: `${r1(goal.start_value)} → ${cur != null ? r1(cur) : '–'} cm${whtr}`,
        progress: cur != null ? goalProgress(goal.start_value, cur, t) : 0,
        unit: 'cm',
      };
    }
    case 'bodyfat': {
      const cur = now.bodyFatPct;
      const eta =
        cur != null && now.trendKg != null ? bodyFatGoalEta(now.trendKg, cur, t, today) : null;
      const reached = cur != null && cur <= t;
      return {
        name: `Body fat ≈ ${t} %`,
        eta: reached
          ? 'Reached'
          : eta?.ok
            ? weeks(eta.value.minWeeks, eta.value.maxWeeks)
            : 'Measure',
        reached,
        sub: `Now ≈ ${cur != null ? Math.round(cur) : '–'} % · tape estimate, ${NAVY_ERROR_LABEL}`,
        progress: cur != null ? goalProgress(goal.start_value, cur, t) : 0,
        unit: '%',
      };
    }
    case 'strength': {
      const reps = goal.target_reps ?? 1;
      const aim = e1rmEpley(t, reps) ?? t;
      const cur = goal.exercise_id ? (now.e1rm.get(goal.exercise_id) ?? null) : null;
      const reached = cur != null && cur >= aim;
      return {
        name: `${goal.label} ${t} kg × ${reps}`,
        eta: reached
          ? 'Reached'
          : cur != null
            ? `≈ ${Math.round(aim - cur)} kg est. max to go`
            : 'Not logged yet',
        reached,
        sub: `Now ≈ ${cur != null ? Math.round(cur) : '–'} kg estimated max`,
        progress: cur != null ? Math.min(1, cur / aim) : 0,
        unit: 'kg',
      };
    }
    case 'custom':
      return { name: goal.label, eta: '', reached: false, sub: '', progress: 0, unit: '' };
  }
}
