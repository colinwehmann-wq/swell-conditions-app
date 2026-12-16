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

// ---------------------------------------------------------------- moving a link out of the first version's plain storage

test('a link in secure storage wins, and the old place is not touched', async () => {
  const secure = memoryStore({ [PROFILE_KEY]: ID });
  const old = memoryStore({ [PROFILE_KEY]: 'ZyXwVuTsRqPoNmLkJiHgFe' });
  assert.equal(await loadProfileId(secure, old), ID);
  assert.deepEqual(old.data, { [PROFILE_KEY]: 'ZyXwVuTsRqPoNmLkJiHgFe' });
});

test('a link found only in the old plain storage is moved to secure storage and deleted from the old place', async () => {
  const secure = memoryStore();
  const old = memoryStore({ [PROFILE_KEY]: ID });
  assert.equal(await loadProfileId(secure, old), ID);
  assert.deepEqual(secure.data, { [PROFILE_KEY]: ID });
  assert.deepEqual(old.data, {}, 'no copy is left lying around unprotected');
  assert.equal(await loadProfileId(secure, old), ID, 'and it is still found next time');
});

test('if secure storage refuses, the link still works this time and the old copy is kept, never lost', async () => {
  const old = memoryStore({ [PROFILE_KEY]: ID });
  assert.equal(await loadProfileId(brokenStore, old), ID);
  assert.deepEqual(old.data, { [PROFILE_KEY]: ID });
});

test('a damaged value in the old place is not moved', async () => {
  const secure = memoryStore();
  const old = memoryStore({ [PROFILE_KEY]: 'garbage' });
  assert.equal(await loadProfileId(secure, old), null);
  assert.deepEqual(secure.data, {});
});

test('nothing anywhere means no profile, and without an old place nothing changes', async () => {
  assert.equal(await loadProfileId(memoryStore(), memoryStore()), null);
  assert.equal(await loadProfileId(memoryStore({ [PROFILE_KEY]: ID })), ID);
});

test('forgetting clears both places', async () => {
  const secure = memoryStore({ [PROFILE_KEY]: ID });
  const old = memoryStore({ [PROFILE_KEY]: ID });
  await forgetProfile(secure, old);
  assert.deepEqual(secure.data, {});
  assert.deepEqual(old.data, {});
});

test('forgetting works even if one of the places is unreachable', async () => {
  const secure = memoryStore({ [PROFILE_KEY]: ID });
  await forgetProfile(brokenStore, secure);
  assert.deepEqual(secure.data, {});
  await forgetProfile(brokenStore, brokenStore);
});
