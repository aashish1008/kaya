import type { Exercise, ProgramExercise } from '../../db/schema';
import { sessionSeconds } from '../../domain/sessionFit';
import { formatDisplayDate, type LocalDate } from '../../domain/localDate';

const MUSCLES: Record<string, string> = {
  chest: 'Chest',
  back: 'Back',
  front_delts: 'Front delts',
  side_delts: 'Side delts',
  rear_delts: 'Rear delts',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  abs: 'Abs',
};

export const muscleLabel = (m: string) => MUSCLES[m] ?? m;

/** Display order of muscles (pickers, legends). */
export const MUSCLE_ORDER = Object.keys(MUSCLES) as (keyof typeof MUSCLES)[];

const EQUIPMENT: Record<string, string> = {
  barbell: 'Barbell',
  bodyweight: 'Bodyweight',
  cable: 'Cable',
  dumbbell: 'Dumbbell',
  machine: 'Machine',
  other: 'Other',
};

export const equipmentLabel = (e: string) => EQUIPMENT[e] ?? e;

/** "3 × 8–12" or "3 × 20–40 s". */
export function setsReps(
  pe: Pick<ProgramExercise, 'sets' | 'rep_min' | 'rep_max' | 'is_time_based'>,
): string {
  return `${pe.sets} × ${pe.rep_min}–${pe.rep_max}${pe.is_time_based ? ' s' : ''}`;
}

/** 120 → "2:00" */
export function restLabel(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** "rest 2 min" / "rest 75 s" for the session line. */
export function restWords(sec: number): string {
  return sec % 60 === 0 ? `rest ${sec / 60} min` : `rest ${restLabel(sec)}`;
}

/** "leave 3–4 reps in reserve" from a range (or a single number). */
export function rirWords(rir: number | { min: number; max: number }): string {
  const r = typeof rir === 'number' ? { min: rir, max: rir } : rir;
  if (r.max === 0) return 'to failure';
  const n = r.min === r.max ? `${r.min}` : `${r.min}–${r.max}`;
  return `leave ${n} ${r.max === 1 ? 'rep' : 'reps'} in reserve`;
}

/** "Upper chest · Triceps" style eyebrow from muscles. */
export function musclesLine(ex: Exercise): string {
  return [ex.primary_muscle, ...ex.secondary_muscles.slice(0, 1)].map(muscleLabel).join(' · ');
}

/** Weight as shown in lists: "16 kg", "30 kg help", "—" for bodyweight. */
export function weightText(ex: Exercise, kg: number | null): string {
  if (ex.load === 'time') return 'Hold';
  if (ex.load === 'bodyweight') return 'Bodyweight';
  if (ex.load === 'added' && (kg == null || kg === 0)) return 'Bodyweight';
  if (kg == null) return 'Start light';
  const n = `${Number(kg.toFixed(2))} kg`;
  return ex.load === 'assisted' ? `${n} help` : ex.load === 'added' ? `+${n}` : n;
}

/** Rough session length: work sets × (45 s + rest) + 5 min warm-up, to the nearest 5 min. */
export function estimateMinutes(pes: Pick<ProgramExercise, 'sets' | 'rest_sec'>[]): number {
  const sec = sessionSeconds(pes);
  return Math.max(10, Math.round(sec / 60 / 5) * 5);
}

/** "Tue 22/12": weekday and day/month, for swap and move labels. */
export const dayShort = (d: LocalDate) => formatDisplayDate(d).replace(/\/\d{4}$/, '');
