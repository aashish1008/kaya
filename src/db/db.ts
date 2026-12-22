import Dexie, { type Table, type Transaction } from 'dexie';
import { nowMs } from '../lib/clock';
import type {
  BackupSnapshot,
  Diagnostic,
  Exercise,
  ExerciseStateRow,
  Food,
  FoodLog,
  Goal,
  MealTemplate,
  MealTemplateItem,
  Measurement,
  Meta,
  Photo,
  Profile,
  Program,
  ProgramDay,
  ProgramExercise,
  Schedule,
  SetLog,
  StepsLog,
  SupplementEvent,
  TableName,
  Targets,
  WeeklyCheckin,
  WeightLog,
  WorkoutSession,
  ScheduleOverride,
  ProgramExerciseOverride,
  ExerciseSetting,
  ProgramDayCustom,
} from './schema';

export type Stores = Partial<Record<TableName, string | null>>;

export type SchemaVersion = {
  version: number;
  /** Only tables that change in this version (Dexie keeps the rest). */
  stores: Stores;
  /** Data migration, run after the pre-upgrade snapshot, in the same transaction. */
  migrate?: (tx: Transaction) => Promise<void>;
};

/** Primary keys and indexes (docs/DATA_MODEL.md "Indexes (Dexie)"). */
const STORES_V1: Stores = {
  profile: 'id',
  targets: 'id, effective_from',
  goal: 'id, kind, archived',
  exercise: 'id, primary_muscle',
  program: 'id, level',
  program_day: 'id, program_id',
  program_exercise: 'id, program_day_id, exercise_id',
  schedule: 'id, program_id',
  workout_session: 'id, date, started_at',
  set_log: 'id, session_id, [exercise_id+completed_at]',
  exercise_state: 'exercise_id',
  food: 'id, name, is_favourite',
  meal_template: 'id',
  meal_template_item: 'id, template_id',
  food_log: 'id, date, food_id',
  weight_log: 'id, &date',
  measurement: 'id, date',
  photo: 'id, date',
  steps_log: 'id, &date',
  supplement_event: 'id, date',
  weekly_checkin: 'id, week_start',
  meta: 'key',
  diagnostics: 'id, at',
  backup_snapshots: 'id, created_at',
};

/**
 * Schema history. To change the schema, append a version (never edit an old one):
 * `{ version: 2, stores: { food: 'id, name, is_favourite, category' }, migrate: async (tx) => … }`.
 */
export const SCHEMA_VERSIONS: readonly SchemaVersion[] = [
  { version: 1, stores: STORES_V1 },
  {
    // Phase 4: moved/skipped sessions, permanent swaps, lightest setting per exercise, session feel.
    version: 2,
    stores: {
      schedule_override: 'id, date, to_date',
      program_exercise_override: 'program_exercise_id',
      exercise_setting: 'exercise_id',
    },
    migrate: async (tx) => {
      await tx
        .table('workout_session')
        .toCollection()
        .modify((s: { feel?: unknown }) => {
          if (s.feel === undefined) s.feel = null;
        });
    },
  },
  {
    // v0.5.2: the user's own version of a program day.
    version: 3,
    stores: { program_day_custom: 'program_day_id' },
  },
];

export const SCHEMA_VERSION = SCHEMA_VERSIONS[SCHEMA_VERSIONS.length - 1]?.version ?? 1;

export const SNAPSHOTS_KEPT = 3;
/** Tables left out of pre-upgrade snapshots (internal, or large). */
const SNAPSHOT_SKIP = new Set<string>(['backup_snapshots', 'diagnostics']);

export class KayaDB extends Dexie {
  profile!: Table<Profile, string>;
  targets!: Table<Targets, string>;
  goal!: Table<Goal, string>;
  exercise!: Table<Exercise, string>;
  program!: Table<Program, string>;
  program_day!: Table<ProgramDay, string>;
  program_exercise!: Table<ProgramExercise, string>;
  schedule!: Table<Schedule, string>;
  workout_session!: Table<WorkoutSession, string>;
  set_log!: Table<SetLog, string>;
  exercise_state!: Table<ExerciseStateRow, string>;
  food!: Table<Food, string>;
  meal_template!: Table<MealTemplate, string>;
  meal_template_item!: Table<MealTemplateItem, string>;
  food_log!: Table<FoodLog, string>;
  weight_log!: Table<WeightLog, string>;
  measurement!: Table<Measurement, string>;
  photo!: Table<Photo, string>;
  steps_log!: Table<StepsLog, string>;
  supplement_event!: Table<SupplementEvent, string>;
  weekly_checkin!: Table<WeeklyCheckin, string>;
  meta!: Table<Meta, string>;
  diagnostics!: Table<Diagnostic, string>;
  backup_snapshots!: Table<BackupSnapshot, string>;
  schedule_override!: Table<ScheduleOverride, string>;
  program_exercise_override!: Table<ProgramExerciseOverride, string>;
  exercise_setting!: Table<ExerciseSetting, string>;
  program_day_custom!: Table<ProgramDayCustom, string>;

  constructor(name = 'kaya', versions: readonly SchemaVersion[] = SCHEMA_VERSIONS) {
    super(name);
    for (const v of versions) {
      const def = this.version(v.version).stores(v.stores as Record<string, string | null>);
      if (v.version > 1) {
        def.upgrade(async (tx) => {
          await snapshotBeforeUpgrade(tx, v.version - 1, v.version);
          await v.migrate?.(tx);
        });
      }
    }
  }
}

/**
 * Copy every table (photo bytes stripped) into backup_snapshots before a migration runs,
 * keeping the last 3. If the migration throws, IndexedDB aborts the whole upgrade and the
 * database stays at the old version with its data intact; the snapshot is a second copy.
 */
export async function snapshotBeforeUpgrade(
  tx: Transaction,
  from: number,
  to: number,
): Promise<void> {
  const data: Record<string, unknown[]> = {};
  // Only the stores that exist at this step: in a multi-step upgrade, later versions'
  // tables are not part of the earlier steps' transaction.
  for (const name of tx.storeNames) {
    if (SNAPSHOT_SKIP.has(name)) continue;
    let table;
    try {
      table = tx.table(name);
    } catch (e) {
      if ((e as Error).name === 'NotFoundError') continue; // created by a later step
      throw e;
    }
    const rows = await table.toArray();
    data[name] =
      name === 'photo' ? rows.map((r: Record<string, unknown>) => ({ ...r, bytes: null })) : rows;
  }
  const snapshots = tx.table<BackupSnapshot, string>('backup_snapshots');
  await snapshots.add({
    id: crypto.randomUUID(),
    created_at: nowMs(),
    from_version: from,
    to_version: to,
    data,
  });
  const all = (await snapshots.toArray()).sort(
    (a, b) => a.created_at - b.created_at || a.to_version - b.to_version,
  );
  const excess = all.slice(0, Math.max(0, all.length - SNAPSHOTS_KEPT)).map((s) => s.id);
  if (excess.length) await snapshots.bulkDelete(excess);
}

let instance: KayaDB | null = null;

/** The app's database (opened lazily). */
export function getDb(): KayaDB {
  instance ??= new KayaDB();
  return instance;
}

export function newId(): string {
  return crypto.randomUUID();
}
