import exercisesJson from '../../data/exercises.json';
import programsJson from '../../data/programs.json';
import foodsJson from '../../data/foods.json';
import type { KayaDB } from './db';
import { getMeta, setMeta } from './repos/meta';
import {
  validate,
  type Exercise,
  type Food,
  type Program,
  type ProgramDay,
  type ProgramExercise,
} from './schema';

type SeedFiles = { exercises: unknown; programs: unknown; foods: unknown };

const DEFAULT_FILES: SeedFiles = {
  exercises: exercisesJson,
  programs: programsJson,
  foods: foodsJson,
};

type RawExercise = {
  id: string;
  name: string;
  primary_muscle: string;
  secondary_muscles: string[];
  equipment: string;
  mechanic: string;
  easier_id: string | null;
  harder_id: string | null;
  is_time_based?: boolean;
  /** Short how-to steps. */
  cues?: string[];
  load: 'external' | 'bodyweight' | 'added' | 'assisted' | 'time';
  howto?: { setup: string[]; steps: string[]; breathe: string; mistakes: string[]; feel: string };
};
type RawProgramExercise = {
  exercise_id: string;
  sets: number;
  rep_min: number;
  rep_max: number;
  target_rir: number;
  rest_sec: number;
  progression: 'linear' | 'double';
};
type RawProgram = {
  id: string;
  name: string;
  level: string;
  days_per_week: number;
  notes?: string;
  week_pattern?: unknown;
  days: {
    id: string;
    name: string;
    cardio?: unknown;
    optional?: boolean;
    exercises?: RawProgramExercise[];
  }[];
};
type RawFood = Omit<
  Food,
  'id' | 'aliases' | 'verified' | 'is_favourite' | 'is_seed' | 'check_note' | 'units'
> & {
  verified: boolean;
  check: string | null;
  aliases?: string;
  units?: Food['units'];
  /**
   * Every earlier name of this food (v1.2.0): their rows are merged into this one on re-seed.
   * Never remove a name: a phone that skipped versions may still hold any of them.
   */
  was?: string[];
};

export type SeedRows = {
  version: string;
  exercises: Exercise[];
  programs: Program[];
  days: ProgramDay[];
  programExercises: ProgramExercise[];
  foods: Food[];
  /** Seed food ids renamed in this data version: old id → new id. */
  renamedFoods: { from: string; to: string }[];
};

/** Stable id for a seed food, e.g. "Dosa, plain" → "food_dosa_plain". */
export function seedFoodId(name: string): string {
  return `food_${name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')}`;
}

const flag = (b: boolean | undefined): 0 | 1 => (b ? 1 : 0);

/** Map and validate the seed files into rows. Throws (with every problem) if the data is invalid. */
export function buildSeedRows(files: SeedFiles = DEFAULT_FILES): SeedRows {
  const ex = files.exercises as { version: number; exercises: RawExercise[] };
  const pr = files.programs as { version: number; programs: RawProgram[] };
  const fd = files.foods as { version: number; foods: RawFood[] };

  const exercises = ex.exercises.map((e) =>
    validate('exercise', {
      id: e.id,
      name: e.name,
      primary_muscle: e.primary_muscle,
      secondary_muscles: e.secondary_muscles,
      equipment: e.equipment,
      mechanic: e.mechanic,
      easier_id: e.easier_id,
      harder_id: e.harder_id,
      cues: (e.cues ?? []).join('\n'),
      is_custom: 0,
      is_time_based: flag(e.is_time_based),
      load: e.load,
      howto: e.howto ?? null,
    }),
  );
  const exerciseIds = new Set(exercises.map((e) => e.id));
  const timeBased = new Set(exercises.filter((e) => e.is_time_based).map((e) => e.id));
  for (const e of exercises) {
    for (const link of [e.easier_id, e.harder_id]) {
      if (link && !exerciseIds.has(link))
        throw new Error(`Exercise ${e.id} links to unknown ${link}`);
    }
  }

  const programs: Program[] = [];
  const days: ProgramDay[] = [];
  const programExercises: ProgramExercise[] = [];
  for (const p of pr.programs) {
    programs.push(
      validate('program', {
        id: p.id,
        name: p.name,
        level: p.level,
        days_per_week: p.days_per_week,
        notes: p.notes ?? '',
        week_pattern: p.week_pattern ?? null,
      }),
    );
    p.days.forEach((d, dayIndex) => {
      days.push(
        validate('program_day', {
          id: d.id,
          program_id: p.id,
          day_index: dayIndex,
          name: d.name,
          cardio: d.cardio ?? null,
          optional: d.optional ? 1 : 0,
        }),
      );
      (d.exercises ?? []).forEach((pe, order) => {
        if (!exerciseIds.has(pe.exercise_id)) {
          throw new Error(`Program day ${d.id} uses unknown exercise ${pe.exercise_id}`);
        }
        programExercises.push(
          validate('program_exercise', {
            id: `${d.id}:${order}`,
            program_day_id: d.id,
            order_idx: order,
            exercise_id: pe.exercise_id,
            sets: pe.sets,
            rep_min: pe.rep_min,
            rep_max: pe.rep_max,
            target_rir: pe.target_rir,
            rest_sec: pe.rest_sec,
            progression: pe.progression,
            is_time_based: timeBased.has(pe.exercise_id) ? 1 : 0,
          }),
        );
      });
    });
  }

  const foods = fd.foods.map((f) => {
    const { check, verified, was, ...rest } = f;
    void was; // only used for renamedFoods below
    return validate('food', {
      ...rest,
      id: seedFoodId(f.name),
      aliases: f.aliases ?? '',
      units: f.units ?? [],
      verified: flag(verified),
      is_favourite: 0,
      is_seed: 1,
      check_note: check ?? null,
    });
  });
  const foodIds = new Set<string>();
  for (const f of foods) {
    if (foodIds.has(f.id)) throw new Error(`Duplicate seed food id ${f.id}`);
    foodIds.add(f.id);
  }

  const renamedFoods = fd.foods.flatMap((f) =>
    (f.was ?? []).map((old) => ({ from: seedFoodId(old), to: seedFoodId(f.name) })),
  );
  const froms = new Set<string>();
  for (const r of renamedFoods) {
    if (foodIds.has(r.from)) throw new Error(`Renamed food ${r.from} is still in the seed`);
    if (froms.has(r.from)) throw new Error(`Food ${r.from} is renamed twice`);
    froms.add(r.from);
  }

  return {
    version: `exercises@${ex.version}+programs@${pr.version}+foods@${fd.version}`,
    exercises,
    programs,
    days,
    programExercises,
    foods,
    renamedFoods,
  };
}

export type SeedResult = 'seeded' | 'up_to_date';

/**
 * Seed exercises, programs and foods on first launch, or when the data files change.
 * Idempotent and atomic (one transaction). Keeps user state: favourites on seed foods,
 * custom exercises and custom foods are never touched.
 */
export async function seedDatabase(
  db: KayaDB,
  files: SeedFiles = DEFAULT_FILES,
): Promise<SeedResult> {
  const rows = buildSeedRows(files);
  if ((await getMeta<string>(db, 'seed_version')) === rows.version) return 'up_to_date';

  await db.transaction(
    'rw',
    [
      db.exercise,
      db.program,
      db.program_day,
      db.program_exercise,
      db.program_exercise_override,
      db.food,
      db.food_log,
      db.meal_template_item,
      db.meta,
    ],
    async () => {
      await db.exercise.bulkPut(rows.exercises);

      // "Always use this" swaps are keyed by slot (day:order). Remember which exercise each
      // swapped slot held, so a reordered day keeps the swap on the same exercise.
      const before = new Map((await db.program_exercise.toArray()).map((pe) => [pe.id, pe]));
      const overrides = await db.program_exercise_override.toArray();

      // Programs are seed-only: replace them so removed days/exercises disappear.
      await db.program_exercise.clear();
      await db.program_day.clear();
      await db.program.clear();
      await db.program.bulkPut(rows.programs);
      await db.program_day.bulkPut(rows.days);
      await db.program_exercise.bulkPut(rows.programExercises);
      await db.program_exercise_override.clear();
      const moved = overrides.flatMap((o) => {
        const old = before.get(o.program_exercise_id);
        if (!old) return [];
        const slot = rows.programExercises.find(
          (pe) => pe.program_day_id === old.program_day_id && pe.exercise_id === old.exercise_id,
        );
        return slot ? [{ ...o, program_exercise_id: slot.id }] : [];
      });
      if (moved.length) await db.program_exercise_override.bulkPut(moved);

      const existing = await db.food.bulkGet(rows.foods.map((f) => f.id));
      // A renamed seed food takes over its old row: favourite, logs and saved meals follow it.
      const olds = await db.food.bulkGet(rows.renamedFoods.map((r) => r.from));
      const renamed = rows.renamedFoods.flatMap((r, i) => {
        const old = olds[i];
        return old?.is_seed ? [{ old, to: r.to }] : [];
      });
      const favFromOld = new Set(renamed.filter((r) => r.old.is_favourite).map((r) => r.to));
      await db.food.bulkPut(
        rows.foods.map((f, i) => ({
          ...f,
          is_favourite: favFromOld.has(f.id) ? 1 : (existing[i]?.is_favourite ?? 0),
        })),
      );
      for (const { old, to } of renamed) {
        await db.food_log.where('food_id').equals(old.id).modify({ food_id: to });
        await db.meal_template_item.filter((m) => m.food_id === old.id).modify({ food_id: to });
        await db.food.delete(old.id);
      }
      await setMeta(db, 'seed_version', rows.version);
    },
  );
  return 'seeded';
}
