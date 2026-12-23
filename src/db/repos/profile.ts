import { nowMs, today } from '../../lib/clock';
import type { LocalDate } from '../../domain/localDate';
import { newId, type KayaDB } from '../db';
import type { Goal, Profile, Schedule, Targets, WeeklyCheckin } from '../schema';
import { putRow } from './base';

/** The app has exactly one profile row. */
export const PROFILE_ID = 'me';

export type ProfileInput = Omit<Profile, 'id' | 'created_at' | 'updated_at'>;

export async function getProfile(db: KayaDB): Promise<Profile | undefined> {
  return db.profile.get(PROFILE_ID);
}

export async function saveProfile(db: KayaDB, input: ProfileInput): Promise<Profile> {
  const existing = await getProfile(db);
  const now = nowMs();
  return putRow(db, 'profile', {
    ...input,
    id: PROFILE_ID,
    created_at: existing?.created_at ?? now,
    updated_at: now,
  });
}

/** Change some profile fields (Settings); everything else stays as it is. */
export async function updateProfile(
  db: KayaDB,
  patch: Partial<Omit<Profile, 'id' | 'created_at' | 'updated_at'>>,
): Promise<Profile | undefined> {
  const existing = await getProfile(db);
  if (!existing) return undefined;
  return putRow(db, 'profile', { ...existing, ...patch, updated_at: nowMs() });
}

// ---- Targets (history; the latest effective row on or before a date wins) --------

export async function addTargets(db: KayaDB, input: Omit<Targets, 'id'>): Promise<Targets> {
  return putRow(db, 'targets', { ...input, id: newId() });
}

export async function targetsOn(db: KayaDB, date: LocalDate): Promise<Targets | undefined> {
  return db.targets.where('effective_from').belowOrEqual(date).last();
}

export async function targetsHistory(db: KayaDB): Promise<Targets[]> {
  return db.targets.orderBy('effective_from').reverse().toArray();
}

// ---- Goals ----------------------------------------------------------------------------

export async function addGoal(db: KayaDB, input: Omit<Goal, 'id'>): Promise<Goal> {
  return putRow(db, 'goal', { ...input, id: newId() });
}

export async function updateGoal(db: KayaDB, goal: Goal): Promise<Goal> {
  return putRow(db, 'goal', goal);
}

export async function activeGoals(db: KayaDB): Promise<Goal[]> {
  return db.goal.where('archived').equals(0).toArray();
}

// ---- Schedule (created at onboarding from the program's week_pattern) ----------------

export async function saveSchedule(
  db: KayaDB,
  input: Omit<Schedule, 'id'> & { id?: string },
): Promise<Schedule> {
  return putRow(db, 'schedule', { ...input, id: input.id ?? newId() });
}

/**
 * The schedule in force on `date`: the latest one started on or before it (a level-up adds one
 * from next Monday), else the first (setup before the program starts).
 */
export async function scheduleOn(db: KayaDB, date: LocalDate): Promise<Schedule | undefined> {
  const all = (await db.schedule.toArray()).sort((a, b) => (a.start_date < b.start_date ? -1 : 1));
  return all.filter((x) => x.start_date <= date).at(-1) ?? all[0];
}

/** The first schedule: its start is the diet and program start (check-in windows count from it). */
export async function firstSchedule(db: KayaDB): Promise<Schedule | undefined> {
  const all = await db.schedule.toArray();
  return all.sort((a, b) => (a.start_date < b.start_date ? -1 : 1))[0];
}

export async function currentSchedule(db: KayaDB): Promise<Schedule | undefined> {
  return scheduleOn(db, today());
}

// ---- Weekly check-ins ---------------------------------------------------------------

export async function saveCheckin(
  db: KayaDB,
  input: Omit<WeeklyCheckin, 'id' | 'created_at'>,
): Promise<WeeklyCheckin> {
  return putRow(db, 'weekly_checkin', { ...input, id: newId(), created_at: nowMs() });
}

export async function checkinHistory(db: KayaDB): Promise<WeeklyCheckin[]> {
  return db.weekly_checkin.orderBy('week_start').reverse().toArray();
}
