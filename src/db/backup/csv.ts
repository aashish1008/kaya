import type { KayaDB } from '../db';
import { alive } from '../repos/base';

type Cell = string | number | null | undefined;

/** RFC 4180 cell: quote when needed, double inner quotes. Guards against formula injection. */
export function csvCell(value: Cell): string {
  if (value == null) return '';
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s) && typeof value === 'string') s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export type CsvExports = { weight: string; measurements: string; sets: string; food: string };

/** CSVs for weight, measurements, sets and food (deleted rows left out), dates as YYYY-MM-DD. */
export async function exportCsvs(db: KayaDB): Promise<CsvExports> {
  return db.transaction(
    'r',
    [db.weight_log, db.measurement, db.set_log, db.workout_session, db.exercise, db.food_log],
    async () => {
      const weights = (await db.weight_log.orderBy('date').toArray()).filter(alive);
      const measures = (await db.measurement.orderBy('date').toArray()).filter(alive);
      const sessions = new Map((await db.workout_session.toArray()).map((s) => [s.id, s]));
      const names = new Map((await db.exercise.toArray()).map((e) => [e.id, e.name]));
      const sets = (await db.set_log.toArray()).filter(alive);
      const food = (await db.food_log.orderBy('date').toArray()).filter(alive);

      const setRows = sets
        .map((s) => ({ s, session: sessions.get(s.session_id) }))
        .sort(
          (a, b) =>
            (a.session?.date ?? '').localeCompare(b.session?.date ?? '') ||
            (a.session?.started_at ?? 0) - (b.session?.started_at ?? 0) ||
            a.s.exercise_id.localeCompare(b.s.exercise_id) ||
            a.s.set_idx - b.s.set_idx,
        );

      return {
        weight: toCsv(
          ['date', 'weight_kg'],
          weights.map((w) => [w.date, w.weight_kg]),
        ),
        measurements: toCsv(
          [
            'date',
            'waist_navel_cm',
            'neck_cm',
            'chest_cm',
            'arm_cm',
            'thigh_cm',
            'hips_cm',
            'notes',
          ],
          measures.map((m) => [
            m.date,
            m.waist_navel_cm,
            m.neck_cm,
            m.chest_cm,
            m.arm_cm,
            m.thigh_cm,
            m.hips_cm,
            m.notes,
          ]),
        ),
        sets: toCsv(
          [
            'date',
            'workout',
            'exercise',
            'set',
            'warm_up',
            'weight_kg',
            'reps',
            'seconds',
            'rir',
            'completed',
          ],
          setRows.map(({ s, session }) => [
            session?.date,
            session?.name,
            names.get(s.exercise_id) ?? s.exercise_id,
            s.set_idx + 1,
            s.is_warmup ? 'yes' : 'no',
            s.weight_kg,
            s.reps,
            s.seconds,
            s.rir,
            s.completed ? 'yes' : 'no',
          ]),
        ),
        food: toCsv(
          ['date', 'meal', 'food', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'fibre_g'],
          food.map((f) => [
            f.date,
            f.meal,
            f.name_snapshot,
            f.grams,
            f.kcal,
            f.protein_g,
            f.carbs_g,
            f.fat_g,
            f.fibre_g,
          ]),
        ),
      };
    },
  );
}
