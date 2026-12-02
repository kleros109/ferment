import { useEffect, useState } from 'react';

/**
 * Persistence layer for the whole app.
 *
 * All storage goes through a small adapter so a future synced or remote
 * backend can replace localStorage in one place (call `setStorageAdapter`)
 * without touching call sites. The default adapter is localStorage and
 * swallows failures (private mode, quota), matching the app's historic
 * behaviour of falling back silently.
 *
 * Keys are versioned and namespaced: a logical key like `ferment_bake_logs`
 * is stored physically as `ferment:v1:bake_logs`. Reads fall back to the
 * legacy unversioned key, and the first write to a key migrates it (writes
 * the versioned key, removes the legacy one), so existing data carries over
 * with no explicit migration pass.
 */
export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const localStorageAdapter: StorageAdapter = {
  getItem(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // ignore
    }
  },
  removeItem(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  },
};

let activeAdapter: StorageAdapter = localStorageAdapter;

/** Swap the storage backend (e.g. a future synced store). Default is localStorage. */
export function setStorageAdapter(adapter: StorageAdapter): void {
  activeAdapter = adapter;
}

export function getStorageAdapter(): StorageAdapter {
  return activeAdapter;
}

const KEY_NAMESPACE = 'ferment:v1:';

/** Physical storage key for a logical key: `ferment_bake_logs` -> `ferment:v1:bake_logs`. */
export function persistedKey(key: string): string {
  return KEY_NAMESPACE + key.replace(/^ferment_/, '');
}

/** Read a raw persisted string, falling back to the legacy unversioned key. */
export function readPersisted(key: string): string | null {
  const physical = persistedKey(key);
  const current = activeAdapter.getItem(physical);
  if (current !== null) return current;
  return physical === key ? null : activeAdapter.getItem(key);
}

/** Write a raw persisted string to the versioned key and drop the legacy key, if any. */
export function writePersisted(key: string, value: string): void {
  const physical = persistedKey(key);
  activeAdapter.setItem(physical, value);
  if (physical !== key) activeAdapter.removeItem(key);
}

function matchesShape<T>(parsed: unknown, initial: T): parsed is T {
  if (initial === null || initial === undefined) return true;
  if (typeof initial === 'number') return typeof parsed === 'number' && Number.isFinite(parsed);
  if (typeof initial === 'string' || typeof initial === 'boolean') return typeof parsed === typeof initial;
  if (Array.isArray(initial)) return Array.isArray(parsed);
  if (typeof initial === 'object') return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
  return true;
}

/** useState that survives reloads via the storage adapter. Falls back silently when storage is unavailable. */
export function usePersistentState<T>(
  key: string,
  initial: T,
  validate?: (value: unknown) => value is T
): [T, (v: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    const raw = readPersisted(key);
    if (raw !== null) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (validate) {
          if (validate(parsed)) return parsed;
        } else if (matchesShape(parsed, initial)) {
          return parsed;
        }
      } catch {
        // fall through to the initial value
      }
    }
    return initial;
  });

  useEffect(() => {
    writePersisted(key, JSON.stringify(value));
  }, [key, value]);

  return [value, setValue];
}
