// Which profile this phone has brought in: just its id, kept in the app's own storage. The storage is passed in, so tests
// use a plain object and the app passes AsyncStorage. Nothing here can throw: unreadable storage means "no profile yet".
//
// The id is a credential (anyone holding it can change that profile), so it lives only here, never in a log, a message or
// a web address the app builds for anything but opening the user's own My alerts page.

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

export async function loadProfileId(store: SecretStore): Promise<string | null> {
  try {
    const id = await store.getItem(PROFILE_KEY);
    return id && ID_RE.test(id) ? id : null;
  } catch {
    return null;
  }
}

export async function forgetProfile(store: SecretStore): Promise<void> {
  try {
    await store.removeItem(PROFILE_KEY);
  } catch {
    // Nothing more to do: it was either gone or unreachable.
  }
}
