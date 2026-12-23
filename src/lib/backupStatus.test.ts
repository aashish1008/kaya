import { backupLabel, daysSinceBackup } from './backupStatus';

const ms = (iso: string) => Date.parse(iso);

describe('backup status', () => {
  it('counts calendar days in the phone zone', () => {
    // 23:30 IST on 20/12 → 07:00 IST on 21/12 is one day, not zero.
    expect(daysSinceBackup(ms('2026-12-20T18:00Z'), ms('2026-12-21T01:30Z'), 'Asia/Kolkata')).toBe(
      1,
    );
    expect(daysSinceBackup(null, ms('2026-12-21T01:30Z'), 'Asia/Kolkata')).toBeNull();
  });
  it('labels', () => {
    expect(backupLabel(null)).toBe('Never backed up');
    expect(backupLabel(0)).toBe('Last backup: today');
    expect(backupLabel(1)).toBe('Last backup: yesterday');
    expect(backupLabel(9)).toBe('Last backup: 9 days ago');
  });
});
