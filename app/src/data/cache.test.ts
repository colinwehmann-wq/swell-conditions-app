import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { CACHE_KEY, loadCache, saveCache, type KeyValueStore } from './cache.ts';

const sample = JSON.parse(readFileSync(new URL('./fixtures/latest.sample.json', import.meta.url), 'utf8'));

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: async (k) => (k in data ? data[k] : null),
    setItem: async (k, v) => {
      data[k] = v;
    },
  };
}

const brokenStore: KeyValueStore = {
  getItem: async () => {
    throw new Error('storage unavailable');
  },
  setItem: async () => {
    throw new Error('storage full');
  },
};

test('what is saved comes back, parsed, with the time it was saved', async () => {
  const store = memoryStore();
  await saveCache(store, sample, 1_700_000_000_000);
  const cached = await loadCache(store);
  assert.ok(cached);
  assert.equal(cached.savedAt, 1_700_000_000_000);
  assert.equal(cached.latest.rows.length, 28);
  assert.equal(cached.latest.generatedLabel, sample.generated_label);
  assert.ok(cached.latest.spots.swamis);
});

test('the raw file is what is stored, so a newer app can read an older copy its own way', async () => {
  const store = memoryStore();
  await saveCache(store, sample, 5);
  const text = store.data[CACHE_KEY];
  assert.ok(text.includes('"generated_label"') && text.includes('"breaks"'));
  assert.ok(!text.includes('generatedLabel'));
});

test('an empty phone has no offline copy', async () => {
  assert.equal(await loadCache(memoryStore()), null);
});

test('a corrupted copy is ignored, not a crash', async () => {
  for (const text of ['', '{', 'not json', 'null', '42', '[]', '{"savedAt":1}', '{"raw":{}}', '{"savedAt":"x","raw":{}}', '{"savedAt":1,"raw":{}}', '{"savedAt":1,"raw":{"breaks":[]}}']) {
    assert.equal(await loadCache(memoryStore({ [CACHE_KEY]: text })), null, text);
  }
});

test('a copy saved under another version of the format is not read', async () => {
  const old = memoryStore({ 'swellpeak.latest.v0': JSON.stringify({ savedAt: 1, raw: sample }) });
  assert.equal(await loadCache(old), null);
});

test('storage that fails never throws: no offline copy, and saving quietly gives up', async () => {
  assert.equal(await loadCache(brokenStore), null);
  await assert.doesNotReject(saveCache(brokenStore, sample, 1));
});

test('saving again replaces the old copy', async () => {
  const store = memoryStore();
  await saveCache(store, sample, 1);
  await saveCache(store, { ...sample, generated_label: 'Tue Dec 15, 6:01 AM PST' }, 2);
  const cached = await loadCache(store);
  assert.equal(cached?.savedAt, 2);
  assert.equal(cached?.latest.generatedLabel, 'Tue Dec 15, 6:01 AM PST');
});
