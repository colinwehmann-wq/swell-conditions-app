// The profile this phone has brought in: loading it at start, bringing one in from a pasted link, ending a snooze, and
// removing it. All the rules live in profile.ts and profile-store.ts (and are tested there); this only holds the state.

import { useCallback, useEffect, useState } from 'react';

import { ProfileError, ProfileNotFound, fetchProfile, parseProfileLink, resumeAlerts, type MyProfile } from './profile';
import { forgetProfile, loadProfileId, saveProfileId } from './profile-store';
import { legacyStore, secretStore } from './secure-storage';

export type ProfileState =
  | { phase: 'loading' }
  /** Nothing brought in yet (or what was saved no longer exists). `message` says why, when there is something to say. */
  | { phase: 'none'; message: string | null }
  /** `remembered` is false when this phone could not save the link, so it will be asked for again next time. */
  | { phase: 'ready'; profile: MyProfile; remembered: boolean; message: string | null }
  /** A profile is saved but the service could not be reached. */
  | { phase: 'failed'; message: string };

const message = (e: unknown): string => (e instanceof ProfileError ? e.message : "Something went wrong. Try again in a moment.");

export function useMyProfile() {
  const [state, setState] = useState<ProfileState>({ phase: 'loading' });
  const [working, setWorking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  /** Read the saved id and fetch its profile. A profile that no longer exists is forgotten; a service that is down is not. */
  const load = useCallback(
    () =>
      loadProfileId(secretStore, legacyStore).then(async (id) => {
        if (!id) {
          setState({ phase: 'none', message: null });
          return;
        }
        try {
          const profile = await fetchProfile(fetch, id);
          setState({ phase: 'ready', profile, remembered: true, message: null });
        } catch (e) {
          if (e instanceof ProfileNotFound) {
            await forgetProfile(secretStore, legacyStore);
            setState({ phase: 'none', message: 'That profile no longer exists on the website, so it has been removed from this phone.' });
          } else {
            setState({ phase: 'failed', message: message(e) });
          }
        }
      }),
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  /** Bring in a profile from what was pasted. Returns an error to show next to the box, or null when it worked. */
  const bringIn = useCallback(async (pasted: string): Promise<string | null> => {
    const id = parseProfileLink(pasted);
    if (!id) return "That doesn't look like a Swellpeak private link. On the website, open My alerts, find “Your private link”, and copy the whole thing.";
    setWorking(true);
    try {
      const profile = await fetchProfile(fetch, id);
      const remembered = await saveProfileId(secretStore, id);
      setState({ phase: 'ready', profile, remembered, message: null });
      return null;
    } catch (e) {
      return message(e);
    } finally {
      setWorking(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  /** End a snooze early. Returns an error to show, or null. */
  const resume = useCallback(async (): Promise<string | null> => {
    if (state.phase !== 'ready') return null;
    setWorking(true);
    try {
      await resumeAlerts(fetch, state.profile.id);
      setState({ ...state, profile: { ...state.profile, snoozedUntil: null } });
      return null;
    } catch (e) {
      return message(e);
    } finally {
      setWorking(false);
    }
  }, [state]);

  const forget = useCallback(async () => {
    await forgetProfile(secretStore, legacyStore);
    setState({ phase: 'none', message: null });
  }, []);

  return { state, working, refreshing, bringIn, refresh, resume, forget };
}
