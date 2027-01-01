import { describe, expect, it } from 'vitest';
import { SaveStore, createMemoryStorage } from '../src/index';

const now0 = (): number => 0;

describe('SaveStore', () => {
  it('writes a versioned envelope and reads it back', () => {
    const storage = createMemoryStorage();
    const store = new SaveStore({ storage, version: 2, prefix: 'g3d:', now: () => 123456 });
    store.write('slot1', { best: 99 });
    expect(store.key('slot1')).toBe('g3d:slot1');
    const raw = JSON.parse(storage.getItem('g3d:slot1') ?? 'null') as unknown;
    expect(raw).toEqual({ v: 2, savedAt: 123456, data: { best: 99 } });
    const result = store.read('slot1', { best: 0 });
    expect(result).toEqual({ data: { best: 99 }, recovered: false, fromVersion: 2 });
  });

  it('returns fallback with reason missing when no entry exists', () => {
    const store = new SaveStore({ storage: createMemoryStorage(), version: 1, now: now0 });
    const fallback = { best: 0 };
    const result = store.read('nope', fallback);
    expect(result).toEqual({ data: fallback, recovered: true, reason: 'missing' });
  });

  it.each([
    ['not json at all', 'not json at all'],
    ['array envelope', '[1,2,3]'],
    ['null envelope', 'null'],
    ['missing v', JSON.stringify({ data: 1 })],
    ['zero v', JSON.stringify({ v: 0, data: 1 })],
    ['fractional v', JSON.stringify({ v: 1.5, data: 1 })],
    ['missing data', JSON.stringify({ v: 1 })],
  ])('treats %s as corrupt and falls back', (_label, raw) => {
    const storage = createMemoryStorage({ s: raw });
    const store = new SaveStore({ storage, version: 1, prefix: '', now: now0 });
    const result = store.read('s', { fallback: true });
    expect(result.recovered).toBe(true);
    expect(result.reason).toBe('corrupt');
    expect(result.data).toEqual({ fallback: true });
  });

  it('falls back on future-version saves', () => {
    const storage = createMemoryStorage({ s: JSON.stringify({ v: 5, savedAt: 1, data: { x: 1 } }) });
    const store = new SaveStore({ storage, version: 2, now: now0 });
    const result = store.read('s', null);
    expect(result.recovered).toBe(true);
    expect(result.reason).toBe('future-version');
    expect(result.fromVersion).toBe(5);
    expect(result.data).toBeNull();
  });

  it('runs a multi-step migration chain v1 → v3', () => {
    const storage = createMemoryStorage({ s: JSON.stringify({ v: 1, savedAt: 1, data: { name: 'old' } }) });
    const store = new SaveStore({
      storage,
      version: 3,
      now: now0,
      migrations: {
        1: (d) => ({ ...(d as { name: string }), level: 1 }),
        2: (d) => ({ ...(d as { name: string; level: number }), level: 2, migrated: true }),
      },
    });
    const result = store.read<{ name: string; level: number; migrated: boolean }>('s', { name: '', level: 0, migrated: false });
    expect(result.recovered).toBe(false);
    expect(result.fromVersion).toBe(1);
    expect(result.data).toEqual({ name: 'old', level: 2, migrated: true });
  });

  it('reports migration-failed when a migration is missing or throws', () => {
    const v1 = JSON.stringify({ v: 1, savedAt: 1, data: { a: 1 } });
    const missing = new SaveStore({ storage: createMemoryStorage({ s: v1 }), version: 2, now: now0 });
    expect(missing.read('s', 'fb')).toEqual({ data: 'fb', recovered: true, reason: 'migration-failed', fromVersion: 1 });

    const throwing = new SaveStore({
      storage: createMemoryStorage({ s: v1 }),
      version: 2,
      now: now0,
      migrations: {
        1: () => {
          throw new Error('boom');
        },
      },
    });
    expect(throwing.read('s', 'fb')).toEqual({ data: 'fb', recovered: true, reason: 'migration-failed', fromVersion: 1 });
  });

  it('remove deletes the stored key', () => {
    const storage = createMemoryStorage();
    const store = new SaveStore({ storage, version: 1, prefix: 'p:', now: now0 });
    store.write('k', 1);
    store.remove('k');
    expect(storage.getItem('p:k')).toBeNull();
    expect(store.read('k', 0).reason).toBe('missing');
  });

  it('rejects non-positive or non-integer versions and requires now', () => {
    expect(() => new SaveStore({ storage: createMemoryStorage(), version: 0, now: now0 })).toThrow(RangeError);
    expect(() => new SaveStore({ storage: createMemoryStorage(), version: 1.2, now: now0 })).toThrow(RangeError);
    expect(() => new SaveStore({ storage: createMemoryStorage(), version: 1, now: undefined as unknown as () => number })).toThrow(TypeError);
  });

  it('falls back gracefully when storage.getItem throws', () => {
    const store = new SaveStore({
      storage: {
        getItem: () => {
          throw new Error('denied');
        },
        setItem: () => undefined,
        removeItem: () => undefined,
      },
      version: 1,
      now: now0,
    });
    expect(store.read('x', 7)).toEqual({ data: 7, recovered: true, reason: 'corrupt' });
  });
});