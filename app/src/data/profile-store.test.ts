import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PROFILE_KEY, forgetProfile, loadProfileId, saveProfileId, type SecretStore } from './profile-store.ts';

const ID = 'AbCdEfGhIjKlMnOpQrStUv';

function memoryStore(initial: Record<string, string> = {}): SecretStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: async (k) => (k in data ? data[k] : null),
    setItem: async (k, v) => {
      data[k] = v;
    },
    removeItem: async (k) => {
      delete data[k];
    },
  };
}

const brokenStore: SecretStore = {
  getItem: async () => {
    throw new Error('storage unavailable');
  },
  setItem: async () => {
    throw new Error('storage full');
  },
  removeItem: async () => {
    throw new Error('storage unavailable');
  },
};

test('a saved id comes back, and is stored under one key', async () => {
  const store = memoryStore();
  assert.equal(await saveProfileId(store, ID), true);
  assert.equal(await loadProfileId(store), ID);
  assert.deepEqual(Object.keys(store.data), [PROFILE_KEY]);
});

test('nothing saved means no profile', async () => {
  assert.equal(await loadProfileId(memoryStore()), null);
});

test('only a valid id is saved, and a damaged saved value is ignored', async () => {
  const store = memoryStore();
  for (const bad of ['', 'short', ID + 'x', '../etc/passwd']) assert.equal(await saveProfileId(store, bad), false, bad);
  assert.deepEqual(store.data, {});
  assert.equal(await loadProfileId(memoryStore({ [PROFILE_KEY]: 'garbage' })), null);
});

test('forgetting removes it', async () => {
  const store = memoryStore();
  await saveProfileId(store, ID);
  await forgetProfile(store);
  assert.equal(await loadProfileId(store), null);
  assert.deepEqual(store.data, {});
});

test('storage that fails never throws: it just means no profile is remembered', async () => {
  assert.equal(await saveProfileId(brokenStore, ID), false);
  assert.equal(await loadProfileId(brokenStore), null);
  await forgetProfile(brokenStore);
});
