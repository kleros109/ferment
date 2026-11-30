import { describe, expect, it } from 'bun:test';
import {
  persistedKey,
  readPersisted,
  setStorageAdapter,
  writePersisted,
  type StorageAdapter,
} from './usePersistentState';

function memoryAdapter(seed: Record<string, string> = {}): StorageAdapter & { store: Map<string, string> } {
  const store = new Map(Object.entries(seed));
  return {
    store,
    getItem: (key) => (store.has(key) ? (store.get(key) as string) : null),
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('persisted storage', () => {
  it('namespaces and versions logical keys', () => {
    expect(persistedKey('ferment_bake_logs')).toBe('ferment:v1:bake_logs');
    expect(persistedKey('ferment_room_temp_f')).toBe('ferment:v1:room_temp_f');
  });

  it('reads legacy keys and migrates a key on its first write', () => {
    const adapter = memoryAdapter({ ferment_bake_logs: '["legacy"]' });
    setStorageAdapter(adapter);

    expect(readPersisted('ferment_bake_logs')).toBe('["legacy"]');

    writePersisted('ferment_bake_logs', '["new"]');
    expect(adapter.store.get('ferment:v1:bake_logs')).toBe('["new"]');
    expect(adapter.store.has('ferment_bake_logs')).toBe(false);
    expect(readPersisted('ferment_bake_logs')).toBe('["new"]');
  });

  it('prefers the versioned key when both exist', () => {
    const adapter = memoryAdapter({ ferment_theme: 'light', 'ferment:v1:theme': 'dark' });
    setStorageAdapter(adapter);
    expect(readPersisted('ferment_theme')).toBe('dark');
  });
});
