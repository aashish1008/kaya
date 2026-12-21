import { fixedClock, resetClock, setClock } from '../lib/clock';
import { KayaDB, SCHEMA_VERSIONS, SNAPSHOTS_KEPT, type SchemaVersion } from './db';
import { saveWeight } from './repos/body';
import { localDate as d } from '../domain/localDate';

const V1 = SCHEMA_VERSIONS;
const next = (n: number, migrate?: SchemaVersion['migrate']): SchemaVersion => ({
  version: n,
  stores: { food: n % 2 === 0 ? 'id, name, is_favourite, category' : 'id, name, is_favourite' },
  ...(migrate ? { migrate } : {}),
});

let name: string;
beforeEach(() => {
  name = `mig-${crypto.randomUUID()}`;
  setClock(fixedClock('2026-12-21T07:00', 'Asia/Kolkata'));
});
afterEach(async () => {
  resetClock();
  await new KayaDB(name).delete();
});

async function withV1Data() {
  const db = new KayaDB(name, V1);
  await saveWeight(db, d('2026-12-21'), 80.4);
  db.close();
}

describe('schema upgrades (PWA_EDITION "Data safety")', () => {
  it('snapshots every table before upgrading, then migrates', async () => {
    await withV1Data();
    const db = new KayaDB(name, [
      ...V1,
      next(2, async (tx) => {
        await tx
          .table('weight_log')
          .toCollection()
          .modify((w: { weight_kg: number }) => {
            w.weight_kg = Math.round(w.weight_kg);
          });
      }),
    ]);
    await db.open();
    expect(db.verno).toBe(2);
    const snaps = await db.backup_snapshots.toArray();
    expect(snaps).toHaveLength(1);
    expect(snaps[0]).toMatchObject({ from_version: 1, to_version: 2 });
    expect((snaps[0]?.data.weight_log as { weight_kg: number }[])[0]?.weight_kg).toBe(80.4);
    expect((await db.weight_log.toArray())[0]?.weight_kg).toBe(80);
    db.close();
  });

  it('keeps only the last 3 snapshots', async () => {
    await withV1Data();
    const versions = [...V1];
    for (let n = 2; n <= 6; n++) {
      versions.push(next(n));
      const db = new KayaDB(name, versions);
      await db.open();
      db.close();
    }
    const db = new KayaDB(name, versions);
    await db.open();
    const snaps = await db.backup_snapshots.toArray();
    expect(snaps).toHaveLength(SNAPSHOTS_KEPT);
    expect(snaps.map((s) => s.to_version).sort()).toEqual([4, 5, 6]);
    db.close();
  });

  it('a failed migration leaves the old database and data untouched', async () => {
    await withV1Data();
    const broken = new KayaDB(name, [
      ...V1,
      next(2, async () => {
        throw new Error('migration bug');
      }),
    ]);
    await expect(broken.open()).rejects.toThrow();
    broken.close();

    const db = new KayaDB(name, V1);
    await db.open();
    expect(db.verno).toBe(1);
    expect((await db.weight_log.toArray())[0]?.weight_kg).toBe(80.4);
    db.close();
  });
});
