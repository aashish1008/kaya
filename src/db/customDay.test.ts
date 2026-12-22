import { exportAll, exportToJson, importAll, parseImport } from './backup/exportImport';
import { SCHEMA_VERSION } from './db';
import { getSessionMinutes, setSessionMinutes } from './repos/plan';
import { programDayCustomSchema } from './schema';
import { seedDatabase } from './seed';
import { setupTestDb } from './testing';

const getDb = setupTestDb();

const item = {
  exercise_id: 'pec_deck',
  sets: 3,
  rep_min: 12,
  rep_max: 15,
  target_rir: 2,
  rest_sec: 75,
  progression: 'double' as const,
  is_time_based: 0 as const,
};

describe('custom days storage (v0.5.2)', () => {
  it('opens at schema version 3 with program_day_custom', async () => {
    const db = getDb();
    expect(SCHEMA_VERSION).toBe(3);
    expect(db.tables.map((t) => t.name)).toContain('program_day_custom');
  });

  it('programDayCustomSchema rejects 0 items and sets 7', () => {
    const base = { program_day_id: 'fb_a', updated_at: 1 };
    expect(programDayCustomSchema.safeParse({ ...base, items: [item] }).success).toBe(true);
    expect(programDayCustomSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(
      programDayCustomSchema.safeParse({ ...base, items: [{ ...item, sets: 7 }] }).success,
    ).toBe(false);
  });

  it('getSessionMinutes defaults to 60 and round-trips 75', async () => {
    const db = getDb();
    expect(await getSessionMinutes(db)).toBe(60);
    await setSessionMinutes(db, 75);
    expect(await getSessionMinutes(db)).toBe(75);
  });

  it('export includes program_day_custom rows', async () => {
    const db = getDb();
    await db.program_day_custom.put({ program_day_id: 'fb_a', items: [item], updated_at: 1 });
    const file = await exportAll(db);
    expect(file.tables.program_day_custom).toEqual([
      { program_day_id: 'fb_a', items: [item], updated_at: 1 },
    ]);
  });

  it('a backup without program_day_custom or session_minutes imports and leaves days suggested at 60 min', async () => {
    const db = getDb();
    await seedDatabase(db);
    const file = await exportAll(db);
    delete file.tables.program_day_custom;
    const old = JSON.parse(exportToJson(file)) as { version: number };
    old.version = 2;
    const parsed = parseImport(JSON.stringify(old));
    if (!parsed.ok) throw new Error(parsed.reason);
    await importAll(db, parsed.value);
    expect(await db.program_day_custom.count()).toBe(0);
    expect(await getSessionMinutes(db)).toBe(60);
  });
});
