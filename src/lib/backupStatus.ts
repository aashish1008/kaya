import { daysBetween } from '../domain/localDate';
import { localDateOf } from './clock';

/** PWA_EDITION.md: Settings shows "Last backup" in amber after 8 days. */
export const BACKUP_STALE_DAYS = 8;

/** Whole calendar days since the last backup in `zone`, or null if there has never been one. */
export function daysSinceBackup(lastMs: number | null | undefined, nowMs: number, zone: string) {
  if (lastMs == null) return null;
  return Math.max(0, daysBetween(localDateOf(lastMs, zone), localDateOf(nowMs, zone)));
}

export function backupLabel(days: number | null): string {
  if (days == null) return 'Never backed up';
  if (days === 0) return 'Last backup: today';
  if (days === 1) return 'Last backup: yesterday';
  return `Last backup: ${days} days ago`;
}
