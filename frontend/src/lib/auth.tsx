'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { actingStore, type Acting } from './acting';
import { api, tokenStore } from './api';
import { applyThemePrefs, parseThemePrefs } from './theme';
import type { Me } from './types';

interface AuthState {
  me: Me | null;
  loading: boolean;
  signIn: (token: string) => Promise<Me | null>;
  signOut: () => void;
  refresh: () => Promise<Me | null>;
  /** The user a trainer is editing; `me` is then that user's data. */
  acting: Acting | null;
  startActing: (who: Acting) => Promise<void>;
  stopActing: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/** On login / session restore, prefer the theme stored in the database. */
function syncThemeFromUser(me: Me | null) {
  const t = me?.user?.theme;
  if (!t) return;
  applyThemePrefs(parseThemePrefs(t));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState<Acting | null>(null);

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) {
      setMe(null);
      return null;
    }
    try {
      let data: Me;
      try {
        data = await api<Me>('/me');
      } catch (e) {
        // The user being edited has left: go back to the trainer's own account.
        if (!actingStore.get() || (e as { status?: number }).status !== 403) throw e;
        actingStore.set(null);
        data = await api<Me>('/me');
      }
      setActing(actingStore.get());
      setMe(data);
      if (!actingStore.get()) syncThemeFromUser(data);
      return data;
    } catch {
      setMe(null);
      return null;
    }
  }, []);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  useEffect(() => {
    const onExpired = () => setMe(null);
    window.addEventListener('fitcoach:unauthorized', onExpired);
    return () => window.removeEventListener('fitcoach:unauthorized', onExpired);
  }, []);

  const startActing = useCallback(
    async (who: Acting) => {
      actingStore.set(who);
      await refresh();
    },
    [refresh],
  );

  const stopActing = useCallback(async () => {
    actingStore.set(null);
    setActing(null);
    await refresh();
  }, [refresh]);

  // A linked user: notice when the trainer starts or ends a workout.
  const watching = !acting && me?.trainer?.id;
  const trainingNow = !!me?.trainingNow;
  useEffect(() => {
    if (!watching) return;
    const id = window.setInterval(async () => {
      try {
        const s = await api<{ trainerRun?: boolean } | null>('/workouts/active');
        if (!!s?.trainerRun !== trainingNow) await refresh();
      } catch {}
    }, 4000);
    return () => window.clearInterval(id);
  }, [watching, trainingNow, refresh]);

  const signIn = useCallback(
    async (token: string) => {
      actingStore.set(null);
      tokenStore.set(token);
      return refresh();
    },
    [refresh],
  );

  const signOut = useCallback(() => {
    const token = tokenStore.get();
    if (token) {
      // Best-effort logout log; do not block clearing the session.
      void api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    }
    tokenStore.clear();
    actingStore.set(null);
    setActing(null);
    setMe(null);
  }, []);

  const value = useMemo(
    () => ({ me, loading, signIn, signOut, refresh, acting, startActing, stopActing }),
    [me, loading, signIn, signOut, refresh, acting, startActing, stopActing],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
