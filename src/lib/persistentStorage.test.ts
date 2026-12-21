import { requestPersistentStorage } from './persistentStorage';

describe('requestPersistentStorage', () => {
  it('returns unsupported when the Storage API is missing', async () => {
    expect(await requestPersistentStorage(undefined)).toBe('unsupported');
  });

  it('does not ask again when already persisted', async () => {
    const persist = vi.fn();
    const result = await requestPersistentStorage({ persisted: async () => true, persist });
    expect(result).toBe('persisted');
    expect(persist).not.toHaveBeenCalled();
  });

  it('asks and reports a grant', async () => {
    const result = await requestPersistentStorage({
      persisted: async () => false,
      persist: async () => true,
    });
    expect(result).toBe('persisted');
  });

  it('reports best-effort when denied', async () => {
    const result = await requestPersistentStorage({
      persisted: async () => false,
      persist: async () => false,
    });
    expect(result).toBe('best-effort');
  });

  it('never throws', async () => {
    const result = await requestPersistentStorage({
      persisted: async () => {
        throw new Error('boom');
      },
      persist: async () => true,
    });
    expect(result).toBe('best-effort');
  });
});
