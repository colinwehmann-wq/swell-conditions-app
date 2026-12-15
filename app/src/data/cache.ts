// The phone's offline copy: the last file that downloaded and parsed, kept so the app still shows something with no
// connection. The storage is passed in, so tests use a plain object and the app passes AsyncStorage.
// Nothing here can throw: a broken, missing or unwritable cache just means "no offline copy".

import { parseLatest, type Latest } from './latest.ts';

export type KeyValueStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

// The number is the shape of what is saved. Change it if that shape changes, and old copies are ignored, not misread.
export const CACHE_KEY = 'swellpeak.latest.v1';

export type Cached = { latest: Latest; savedAt: number };

/** Save the raw file (not the parsed one), so a newer version of the app can read an older copy its own way. */
export async function saveCache(store: KeyValueStore, raw: unknown, savedAt: number): Promise<void> {
  try {
    await store.setItem(CACHE_KEY, JSON.stringify({ savedAt, raw }));
  } catch {
    // Storage full or unavailable: the app works, it just won't have an offline copy.
  }
}

export async function loadCache(store: KeyValueStore): Promise<Cached | null> {
  try {
    const text = await store.getItem(CACHE_KEY);
    if (!text) return null;
    const saved: unknown = JSON.parse(text);
    if (typeof saved !== 'object' || saved === null) return null;
    const { savedAt, raw } = saved as { savedAt?: unknown; raw?: unknown };
    if (typeof savedAt !== 'number') return null;
    return { latest: parseLatest(raw), savedAt };
  } catch {
    return null;
  }
}
