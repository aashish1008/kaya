/**
 * When the user usually trains (v1.2.0): a local "HH:MM" on the profile. Morning / afternoon /
 * evening set a usual start time the user can adjust.
 */
export type TrainingSlot = 'morning' | 'afternoon' | 'evening';

export const SLOT_TIME: Record<TrainingSlot, string> = {
  morning: '07:00',
  afternoon: '13:00',
  evening: '19:00',
};

/** RESEARCH (Guest 2021): caffeine helps ~60 min before training but not within 6–8 h of bed. */
export const LATE_SESSION_FROM = '15:00';

export function isTrainingTime(s: unknown): s is string {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

/** Morning before 12:00, afternoon before 17:00, evening after. */
export function slotOf(time: string): TrainingSlot {
  return time < '12:00' ? 'morning' : time < '17:00' ? 'afternoon' : 'evening';
}

export function isLateSession(time: string): boolean {
  return time >= LATE_SESSION_FROM;
}
