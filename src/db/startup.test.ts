import { listDiagnostics } from './repos/meta';
import { initDatabase } from './startup';
import { setupTestDb } from './testing';

const getDb = setupTestDb();

describe('startup (RELIABILITY §4)', () => {
  it('opens and seeds on first launch, then does nothing extra', async () => {
    const db = getDb();
    expect(await initDatabase(db)).toEqual({ opened: true, seed: 'seeded', purged: 0 });
    expect((await initDatabase(db)).seed).toBe('up_to_date');
  });

  it('carries on when seeding fails, and logs why', async () => {
    const db = getDb();
    const r = await initDatabase(db, { seed: () => Promise.reject(new Error('bad seed')) });
    expect(r).toMatchObject({ opened: true, seed: 'failed' });
    expect((await listDiagnostics(db))[0]?.message).toBe('bad seed');
  });
});
