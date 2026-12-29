import { unzipSync } from 'fflate';
import { localDate as d } from '../domain/localDate';
import { KayaDB } from './db';
import { createBackupFiles } from './backup/backup';
import { csvCell, exportCsvs } from './backup/csv';
import {
  exportAll,
  exportToJson,
  importAll,
  parseImport,
  restoreBackup,
  type ExportFile,
} from './backup/exportImport';
import { exportPhotosZip, importPhotosZip } from './backup/photos';
import { savePhoto, saveMeasurement, saveWeight } from './repos/body';
import { logFood, quickAdd } from './repos/food';
import { saveProfile } from './repos/profile';
import { saveSet, startSession } from './repos/training';
import { seedDatabase } from './seed';
import { setupTestDb } from './testing';

const getDb = setupTestDb();
const TODAY = d('2026-12-21');

async function fillWithData(db: KayaDB) {
  await seedDatabase(db);
  await saveProfile(db, {
    name: 'Me',
    birth_date: d('1996-06-01'),
    sex: 'male',
    height_cm: 175,
    activity_level: 2,
    diet_type: 'egg',
    training_days: 6,
    checkin_weekday: 0,
    db_increment_kg: 2.5,
    bb_upper_increment_kg: 2.5,
    bb_lower_increment_kg: 5,
    machine_increment_kg: 5,
    level: 'beginner',
    level_started_on: d('2026-12-14'),
    equipment: ['machines', 'dumbbells'],
  });
  await saveWeight(db, TODAY, 80.4);
  await saveMeasurement(db, {
    date: TODAY,
    waist_navel_cm: 92,
    neck_cm: 38,
    chest_cm: null,
    arm_cm: 33.5,
    thigh_cm: null,
    hips_cm: null,
    notes: 'After "rest" day, morning',
  });
  const s = await startSession(db, { name: 'Chest + Triceps', programDayId: 'split_chest_tri' });
  await saveSet(db, {
    session_id: s.id,
    exercise_id: 'machine_chest_press',
    set_idx: 0,
    is_warmup: 0,
    weight_kg: 40,
    reps: 10,
    seconds: null,
    rir: 2,
    completed: 1,
  });
  await logFood(db, {
    date: TODAY,
    meal: 'lunch',
    food: (await db.food.get('food_chicken_breast'))!,
    grams: 150,
  });
  await quickAdd(db, {
    date: TODAY,
    meal: 'snack',
    name: '=SUM(A1)',
    kcal: 100,
    protein_g: 5,
    carbs_g: 10,
    fat_g: 3,
    fibre_g: 1,
  });
  await savePhoto(db, {
    date: TODAY,
    pose: 'front',
    flexed: 0,
    bytes: new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]).buffer,
    width: 810,
    height: 1080,
  });
}

const withoutStamp = (f: ExportFile) => ({ ...f, exported_at: 0 });

describe('export → import round trip', () => {
  it('restores exactly the same data into an empty database', async () => {
    const db = getDb();
    await fillWithData(db);
    const original = await exportAll(db);
    const parsed = parseImport(exportToJson(original));
    expect(parsed.ok).toBe(true);

    const fresh = new KayaDB(`restore-${crypto.randomUUID()}`);
    await fresh.open();
    if (parsed.ok) await importAll(fresh, parsed.value);
    expect(withoutStamp(await exportAll(fresh))).toEqual(withoutStamp(original));
    await fresh.delete();
  });

  it('import replaces everything, never merges', async () => {
    const db = getDb();
    await fillWithData(db);
    const backup = exportToJson(await exportAll(db));
    await saveWeight(db, d('2026-12-22'), 79.9);
    const parsed = parseImport(backup);
    if (!parsed.ok) throw new Error(parsed.reason);
    await importAll(db, parsed.value);
    expect((await db.weight_log.toArray()).map((w) => w.date)).toEqual(['2026-12-21']);
  });

  it('restoring an older backup brings its foods up to date straight away', async () => {
    const db = getDb();
    await fillWithData(db);
    // An older backup: the carrot under its old name and an old data version.
    const carrot = (await db.food.get('food_carrot_raw'))!;
    await db.food.delete('food_carrot_raw');
    await db.food.put({ ...carrot, id: 'food_carrot', name: 'Carrot', is_favourite: 1 });
    await db.meta.put({ key: 'seed_version', value: 'exercises@5+programs@4+foods@3' });
    const parsed = parseImport(exportToJson(await exportAll(db)));
    if (!parsed.ok) throw new Error(parsed.reason);
    await restoreBackup(db, parsed.value);
    expect(await db.food.get('food_carrot')).toBeUndefined();
    expect((await db.food.get('food_carrot_raw'))?.is_favourite).toBe(1);
  });
});

describe('import checks the whole file first', () => {
  it.each([
    ['not JSON', 'hello', 'not valid JSON'],
    ['another app', JSON.stringify({ app: 'other', version: 1, tables: {} }), 'not a Kaya backup'],
    [
      'a newer version',
      JSON.stringify({ app: 'kaya', version: 99, tables: {} }),
      'newer version of Kaya',
    ],
    [
      'an unknown table',
      JSON.stringify({ app: 'kaya', version: 1, tables: { secrets: [] } }),
      'Unknown table',
    ],
  ])('rejects %s', (_, text, message) => {
    const r = parseImport(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain(message);
  });

  it('one bad row → nothing imported, and the problem is named', async () => {
    const db = getDb();
    await fillWithData(db);
    const file = await exportAll(db);
    (file.tables.weight_log as { weight_kg: number }[])[0]!.weight_kg = 400;
    const r = parseImport(exportToJson(file));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain('weight_log row 1: weight_kg');
    expect(await db.weight_log.count()).toBe(1);
  });
});

describe('CSV exports', () => {
  it('weight, measurements, sets and food with DD-safe ISO dates', async () => {
    const db = getDb();
    await fillWithData(db);
    const csv = await exportCsvs(db);
    expect(csv.weight).toBe('date,weight_kg\r\n2026-12-21,80.4\r\n');
    expect(csv.measurements).toContain('2026-12-21,92,38,,33.5,,,"After ""rest"" day, morning"');
    expect(csv.sets).toContain('2026-12-21,Chest + Triceps,Machine chest press,1,no,40,10,,2,yes');
    expect(csv.food).toContain('2026-12-21,lunch,Chicken breast,150,248,46.5');
  });

  it('neutralises spreadsheet formulas', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell(-5)).toBe('-5');
  });
});

describe('photos backup', () => {
  it('zips JPEGs with an index and restores them', async () => {
    const db = getDb();
    await fillWithData(db);
    const zip = await exportPhotosZip(db);
    expect(zip).not.toBeNull();
    const names = Object.keys(unzipSync(zip!));
    expect(names).toContain('photos.json');
    expect(names.some((n) => n.startsWith('2026-12-21_front_') && n.endsWith('.jpg'))).toBe(true);

    await db.photo.clear();
    const r = await importPhotosZip(db, zip!);
    expect(r).toEqual({ ok: true, value: 1 });
    const restored = (await db.photo.toArray())[0];
    expect(new Uint8Array(restored!.bytes!)).toEqual(
      new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]),
    );
  });

  it('a JSON import keeps the photo bytes already on the phone', async () => {
    const db = getDb();
    await fillWithData(db);
    const parsed = parseImport(exportToJson(await exportAll(db)));
    if (!parsed.ok) throw new Error(parsed.reason);
    await importAll(db, parsed.value);
    expect((await db.photo.toArray())[0]?.bytes?.byteLength).toBe(7);
  });

  it('rejects files that are not a photos backup', async () => {
    const db = getDb();
    expect((await importPhotosZip(db, new Uint8Array([1, 2, 3]))).ok).toBe(false);
  });
});

describe('backup files', () => {
  it('are named kaya-YYYY-MM-DD.* (PWA_EDITION.md)', async () => {
    const db = getDb();
    await fillWithData(db);
    const files = await createBackupFiles(db);
    expect(files.json.name).toBe('kaya-2026-12-21.json');
    expect(files.csv.map((f) => f.name)).toEqual([
      'kaya-weight-2026-12-21.csv',
      'kaya-measurements-2026-12-21.csv',
      'kaya-sets-2026-12-21.csv',
      'kaya-food-2026-12-21.csv',
    ]);
    expect(files.photos?.name).toBe('kaya-photos-2026-12-21.zip');
    expect(parseImport(await files.json.text()).ok).toBe(true);
  });
});
