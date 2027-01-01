/** Shared by the trainer screens. Mirrors the website's lib/trainer.ts. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { useLive } from './live';
import type { Session, Trainee } from './types';

export type Row = Trainee & { receivedAt: number };
export type Send = (path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown) => void;

export const PERSON_COLORS = ['#4f46e5', '#c2410c', '#be185d', '#0f766e', '#7e22ce', '#4d7c0f'];
export const personColor = (index: number) => PERSON_COLORS[Math.max(0, index) % PERSON_COLORS.length];
export const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');

export const allSets = (s: Session) => s.exercises.flatMap((ex) => ex.sets.map((set) => ({ ex, set })));

/** The set the timer is on, otherwise the next one after the set done last. */
export function currentSet(s: Session) {
  const sets = allSets(s);
  const timed = s.timer?.kind === 'work' ? sets.find((x) => x.set.id === s.timer!.setId) : undefined;
  if (timed) return timed;
  let last = -1;
  let when = 0;
  sets.forEach((x, i) => {
    const t = x.set.completedAt ? new Date(x.set.completedAt).getTime() : 0;
    if (t > when) [last, when] = [i, t];
  });
  return [...sets.slice(last + 1), ...sets.slice(0, last + 1)].find((x) => !x.set.completed) ?? null;
}

export function statusOf(s: Session | null) {
  if (!s) return 'Not training';
  if (!s.trainerRun) return 'Training alone';
  if (s.timer?.paused) return 'Paused';
  return s.timer?.kind === 'rest' ? 'Resting' : s.timer ? 'Working' : 'Ready';
}

export function useNowTick(ms = 500) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** `receivedAt` is when the session arrived, so the clock runs smoothly between refreshes. */
export function livePhase(s: Session, receivedAt: number, now: number) {
  const t = s.timer;
  const next = currentSet(s);
  const elapsed = t ? t.elapsed + (t.paused ? 0 : Math.max(0, now - receivedAt) / 1000) : 0;
  const left = t ? Math.max(0, Math.ceil(t.durationSec - elapsed)) : 0;
  const total = Math.max(0, (now - new Date(s.startedAt).getTime()) / 1000);
  const phase: 'work' | 'rest' | 'idle' | 'done' = t ? t.kind : next ? 'idle' : 'done';
  const label = !t
    ? !next ? 'ALL SETS DONE' : s.mode === 'auto' ? 'READY' : 'WORKOUT TIME'
    : t.paused ? 'PAUSED' : t.kind === 'work' ? (left ? 'WORKING' : 'TIME’S UP') : left ? 'RESTING' : 'REST OVER';
  return { phase, label, left, total, fill: t ? Math.min(100, (elapsed / t.durationSec) * 100) : 0 };
}

export function useTrainees() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  /** Goes up on every change, so a slower, older refresh cannot overwrite it. */
  const version = useRef(0);

  const load = useCallback(async () => {
    const seen = version.current;
    try {
      const list = await api<Trainee[]>('/trainer/trainees', { silent: true });
      if (seen === version.current) {
        setRows(list.map((t) => ({ ...t, receivedAt: Date.now() })));
        setErr(null);
      }
    } catch (e) {
      setErr((e as Error).message);
    }
  }, []);
  useEffect(() => void load(), [load]);
  useLive(() => void load());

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
  /** Saves for one user go one after another, so two quick edits cannot overwrite each other. */
  const queue = useRef(Promise.resolve());
  const waiting = useRef(0);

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

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    setErr(null);
    try {
      await queue.current; // edits first, then the button
      onChanged(await api<Trainee>(`/trainer/trainees/${trainee.id}/action`, { body: { action, ...extra } }));
      setBusy(false);
      return true;
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
      return false;
    }
  }

  return { s: trainee.session, busy, err, send, act };
}
