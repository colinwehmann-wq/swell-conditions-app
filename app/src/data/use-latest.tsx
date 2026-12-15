import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { loadCache, saveCache } from './cache';
import { fetchLatestRaw, parseLatest, type Latest } from './latest';

type Value = {
  data: Latest | null;
  /** The moment ages are measured from, in ms since 1970: when the data was loaded onto the screen. */
  fetchedAt: number;
  /** True while the data on screen is the copy saved on this phone and a fresh download has not arrived. */
  fromCache: boolean;
  error: string | null;
  loading: boolean;
  refreshing: boolean;
  refresh: () => void;
};

const Ctx = createContext<Value | null>(null);

export function LatestProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Latest | null>(null);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [fromCache, setFromCache] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Once a fresh download has arrived, a slow-to-read offline copy must never replace it.
  const gotFresh = useRef(false);

  // The first load and every pull-to-refresh go through here. A failed download keeps whatever is already on screen
  // (fresh or saved) and only adds a message.
  const download = useCallback(
    () =>
      fetchLatestRaw(fetch)
        .then((raw) => {
          const next = parseLatest(raw);
          gotFresh.current = true;
          setData(next);
          setFetchedAt(Date.now());
          setFromCache(false);
          setError(null);
          void saveCache(AsyncStorage, raw, Date.now());
        })
        .catch((e: unknown) => setError(e instanceof Error ? e.message : "Couldn't load the surf data."))
        .finally(() => {
          setLoading(false);
          setRefreshing(false);
        }),
    [],
  );

  useEffect(() => {
    void loadCache(AsyncStorage).then((cached) => {
      if (!cached || gotFresh.current) return;
      setData(cached.latest);
      setFetchedAt(Date.now());
      setFromCache(true);
      setLoading(false);
    });
    void download();
  }, [download]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    void download();
  }, [download]);

  const value = useMemo<Value>(
    () => ({ data, fetchedAt, fromCache, error, loading, refreshing, refresh }),
    [data, fetchedAt, fromCache, error, loading, refreshing, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLatest(): Value {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLatest must be used inside LatestProvider');
  return v;
}
