// Which profile this phone has brought in: just its id, kept in secure storage. The storage is passed in, so tests use a
// plain object and the app passes the phone's Keychain (secure-storage.ts). Nothing here can throw: unreadable storage
// means "no profile yet".
//
// The id is a credential (anyone holding it can change that profile), so it lives only here, never in a log, a message or
// a web address the app builds for anything but opening the user's own My alerts page.
//
// `legacy` is the ordinary storage the first version of the app used. An id found there is moved into secure storage and
// deleted from the old place, so it does not linger unprotected on a phone that tried the first version.

import { ID_RE } from './profile.ts';

export type SecretStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

// The number is the shape of what is saved. Change it if that shape changes, and old values are ignored, not misread.
export const PROFILE_KEY = 'swellpeak.profile-id.v1';

/** true when the id was saved; false when storage refused, so the screen can say it won't be remembered. */
export async function saveProfileId(store: SecretStore, id: string): Promise<boolean> {
  if (!ID_RE.test(id)) return false;
  try {
    await store.setItem(PROFILE_KEY, id);
    return true;
  } catch {
    return false;
  }
}

async function read(store: SecretStore): Promise<string | null> {
  try {
    const id = await store.getItem(PROFILE_KEY);
    return id && ID_RE.test(id) ? id : null;
  } catch {
    return null;
  }
}

async function remove(store: SecretStore): Promise<void> {
  try {
    await store.removeItem(PROFILE_KEY);
  } catch {
    // Nothing more to do: it was either gone or unreachable.
  }
}

export async function loadProfileId(store: SecretStore, legacy?: SecretStore): Promise<string | null> {
  const id = await read(store);
  if (id || !legacy) return id;
  const old = await read(legacy);
  if (!old) return null;
  // Only delete the old copy once the new one is safely saved, so the link is never lost in between. If secure storage
  // refuses, the id still works for this session and the old copy stays for the next try.
  if (await saveProfileId(store, old)) await remove(legacy);
  return old;
}

/** Forget the profile everywhere it might be kept. */
export async function forgetProfile(store: SecretStore, legacy?: SecretStore): Promise<void> {
  await remove(store);
  if (legacy) await remove(legacy);
}
