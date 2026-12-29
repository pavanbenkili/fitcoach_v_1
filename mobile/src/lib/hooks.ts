import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { api } from './api';

/** Loads `path` every time the screen comes into view, so edits made elsewhere show up. */
export function useFetch<T>(path: string, as?: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api<T>(path, { as }));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
    setLoading(false);
  }, [path, as]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  return { data, error, loading, reload, setData };
}
