import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, session } from './api';
import { useLive } from './live';
import { stopTimerNotice } from './notification';
import type { Me } from './types';

interface Value {
  me: Me | null;
  loading: boolean;
  error: string | null;
  refresh: (silent?: boolean) => Promise<void>;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
}
const Ctx = createContext<Value | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (silent = false) => {
    setError(null);
    try {
      setMe(await api<Me>('/me', { silent }));
    } catch (e) {
      // A dead network must not look like a sign-out: keep the token and offer a retry.
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    session.onExpired(() => {
      stopTimerNotice();
      setMe(null);
    });
    (async () => {
      if (await session.load()) await refresh();
      setLoading(false);
    })();
  }, [refresh]);

  const trainingNow = !!me?.trainingNow;
  useLive(() => {
    void api<{ trainerRun?: boolean } | null>('/workouts/active', { silent: true })
      .then((s) => (!!s?.trainerRun !== trainingNow ? refresh(true) : null))
      .catch(() => {});
  }, !!me?.trainer);

  const signIn = async (token: string) => {
    await session.set(token);
    await refresh();
  };
  const signOut = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    await session.set(null);
    stopTimerNotice();
    setError(null);
    setMe(null);
  };

  return <Ctx.Provider value={{ me, loading, error, refresh, signIn, signOut }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth needs AuthProvider');
  return v;
}
