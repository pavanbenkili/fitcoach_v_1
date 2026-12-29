'use client';

/** Shared by the Trainer page and Focus mode, so both control a workout in the same way. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { currentSet } from '@/components/LiveSession';
import type { Send } from '@/components/SetEditor';
import { api } from './api';
import { useLive } from './live';
import type { Session, Trainee } from './types';

export type Row = Trainee & { receivedAt: number };

/** Which user the trainer is looking at, kept while moving between the two screens. */
export const SHOWN_KEY = 'fitcoach_shown';

export function statusOf(s: Session | null) {
  if (!s) return 'Not training';
  if (!s.trainerRun) return 'Training alone';
  if (s.timer?.paused) return 'Paused';
  return s.timer?.kind === 'rest' ? 'Resting' : s.timer ? 'Working' : 'Ready';
}

export function useTrainees(enabled: boolean) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  /** Goes up on every change, so a slower, older refresh cannot overwrite it. */
  const version = useRef(0);

  const load = useCallback(async () => {
    const seen = version.current;
    try {
      const list = await api<Trainee[]>('/trainer/trainees');
      if (seen === version.current) {
        setRows(list.map((t) => ({ ...t, receivedAt: Date.now() })));
        setErr(null);
      }
    } catch (e) {
      setErr((e as Error).message);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void load();
  }, [enabled, load]);
  // Reload only when the server says something changed.
  useLive(() => void load(), enabled);

  /** Call before sending a change. */
  const touch = useCallback(() => {
    version.current++;
  }, []);
  /** `null` removes the user from the list. */
  const change = useCallback((id: string, next: Trainee | null) => {
    version.current++;
    setRows((all) =>
      next ? (all ?? []).map((r) => (r.id === id ? { ...next, receivedAt: Date.now() } : r)) : (all ?? []).filter((r) => r.id !== id),
    );
  }, []);

  return { rows, err, load, touch, change };
}

export function useTraineeControls({
  trainee,
  onChanged,
  onSending,
  onStale,
}: {
  trainee: Row;
  onChanged: (next: Trainee | null) => void;
  onSending: () => void;
  onStale: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [asking, setAsking] = useState<'remove' | 'discard' | null>(null);
  const [dayId, setDayId] = useState<string | null>(null);
  /** Saves for one user go one after another, so two quick edits cannot overwrite each other. */
  const queue = useRef(Promise.resolve());
  const waiting = useRef(0);

  const s = trainee.session;
  const hit = s ? currentSet(s) : null;

  const send: Send = (path, method, body) => {
    setErr(null);
    onSending();
    waiting.current++;
    queue.current = queue.current.then(async () => {
      try {
        const session = await api<Session>(path, { method, body, as: trainee.id });
        // Show the result of the last save only, so earlier replies do not undo newer picks.
        if (waiting.current === 1) onChanged({ ...trainee, session });
      } catch (e) {
        setErr((e as Error).message);
        onStale();
      }
      waiting.current--;
    });
  };

  async function run(work: () => Promise<Trainee | null>) {
    setBusy(true);
    setErr(null);
    setAsking(null);
    try {
      await queue.current; // edits first, then the button
      onChanged(await work());
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }
  const act = (action: string, extra: Record<string, unknown> = {}) =>
    void run(() => api<Trainee>(`/trainer/trainees/${trainee.id}/action`, { body: { action, ...extra } }));

  return { s, hit, busy, err, asking, setAsking, setDayId, dayId, send, run, act };
}
