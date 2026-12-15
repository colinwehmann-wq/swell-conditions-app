import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { fetchLatest, type Latest } from './latest';

type Value = {
  data: Latest | null;
  /** When the data was last fetched, in ms since 1970, so ages are worked out from a fixed moment. */
  fetchedAt: number;
  error: string | null;
  loading: boolean;
  refreshing: boolean;
  refresh: () => void;
};

const Ctx = createContext<Value | null>(null);

export function LatestProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Latest | null>(null);
  const [fetchedAt, setFetchedAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Both the first load and a pull-to-refresh go through here. A failed refresh keeps whatever is already on screen
  // and only adds a message.
  const apply = useCallback(
    (request: Promise<Latest>) =>
      request
        .then(
          (next) => {
            setData(next);
            setFetchedAt(Date.now());
            setError(null);
          },
          (e: unknown) => setError(e instanceof Error ? e.message : "Couldn't load the surf data."),
        )
        .finally(() => {
          setLoading(false);
          setRefreshing(false);
        }),
    [],
  );

  useEffect(() => {
    void apply(fetchLatest(fetch));
  }, [apply]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    void apply(fetchLatest(fetch));
  }, [apply]);

  const value = useMemo<Value>(
    () => ({ data, fetchedAt, error, loading, refreshing, refresh }),
    [data, fetchedAt, error, loading, refreshing, refresh],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLatest(): Value {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLatest must be used inside LatestProvider');
  return v;
}
