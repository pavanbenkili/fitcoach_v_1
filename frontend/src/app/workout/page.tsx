'use client';

import { ArrowLeft, Check, Plus, Timer } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircularRepPicker } from '@/components/CircularRepPicker';
import { ExerciseHowToSheet, HowToButton } from '@/components/ExerciseHowToSheet';
import { Button, Notice, ProgressBar, Sheet, Spinner, Stat, Surface } from '@/components/ui';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { clock, formatKg, unitFor } from '@/lib/format';
import { useFetch } from '@/lib/hooks';
import type { Exercise, SessionExercise, SetEntry, Session } from '@/lib/types';

interface Draft {
  weight: string;
  target: number | null;
  reps: number | null;
}

/** Work or rest phase driven by exercise timing (auto mode). */
type Guide =
  | { kind: 'work'; setId: string; startedAt: number; durationSec: number }
  | { kind: 'rest'; setId: string; startedAt: number; durationSec: number };

const num = (v: string) => (v.trim() === '' ? NaN : Number(v.replace(',', '.')));

/**
 * Work window for one set from the exercise type:
 * time holds / intervals → target seconds; steady cardio → minutes;
 * strength → about 1–2 minutes from target reps (and compound lifts).
 */
function workSecondsFor(ex: SessionExercise, draft: Draft): number {
  const e = ex.exercise;
  if (e.type === 'steady_cardio') {
    const mins = draft.target ?? Math.round((draft.reps ?? 20));
    return Math.max(60, Math.round(mins * 60));
  }
  if (e.metric === 'time') {
    return Math.max(20, draft.target ?? draft.reps ?? 30);
  }
  const reps = draft.target ?? draft.reps ?? 10;
  const base = Math.round(reps * 4 + (e.compound ? 25 : 15));
  return Math.min(120, Math.max(45, base));
}

function flatQueue(session: Session): { ex: SessionExercise; set: SetEntry }[] {
  const out: { ex: SessionExercise; set: SetEntry }[] = [];
  for (const ex of session.exercises) {
    for (const set of ex.sets) out.push({ ex, set });
  }
  return out;
}

/* ------------------------------------------------------------ timers */

function ElapsedClock({ since, className }: { since: string; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [since]);
  const startMs = new Date(since).getTime();
  const elapsed = Number.isFinite(startMs) ? (now - startMs) / 1000 : 0;
  return <span className={cn('num tabular-nums', className)}>{clock(elapsed)}</span>;
}

function useNow(active: boolean, ms = 100) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [active, ms]);
  return now;
}

function guideProgress(guide: Guide | null, now: number): number {
  if (!guide) return 0;
  const elapsed = (now - guide.startedAt) / 1000;
  return Math.min(100, Math.max(0, (elapsed / Math.max(1, guide.durationSec)) * 100));
}

function guideLeft(guide: Guide | null, now: number): number {
  if (!guide) return 0;
  return Math.max(0, Math.ceil(guide.durationSec - (now - guide.startedAt) / 1000));
}

function pickerRange(ex: SessionExercise['exercise']): { min: number; max: number; step: number; unit: string } {
  if (ex.type === 'steady_cardio') return { min: 5, max: 45, step: 5, unit: 'min' };
  if (ex.metric === 'time') return { min: 15, max: 90, step: 5, unit: 'sec' };
  return { min: 1, max: 20, step: 1, unit: 'reps' };
}

function elapsedLabel(startedAt: string, at: string | null): string {
  if (!at) return '—';
  return clock((new Date(at).getTime() - new Date(startedAt).getTime()) / 1000);
}

/* -------------------------------------------------------------- page */

/** Static hosting cannot pre-build a page per workout, so the id travels as /workout?id=... */
export default function WorkoutPage() {
  return (
    <Suspense fallback={null}>
      <WorkoutScreen />
    </Suspense>
  );
}

function WorkoutScreen() {
  const id = useSearchParams().get('id') ?? '';
  const router = useRouter();
  const { data: session, error, loading, setData } = useFetch<Session>(id ? `/workouts/${id}` : null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busySet, setBusySet] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; msg: string } | null>(null);
  const [guide, setGuide] = useState<Guide | null>(null);
  const [sheet, setSheet] = useState<'finish' | 'discard' | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [howto, setHowto] = useState<Exercise | null>(null);
  const seeded = useRef(false);
  const autoBusy = useRef(false);
  const guideRef = useRef<Guide | null>(null);
  /** Prevent the same work/rest phase from advancing more than once. */
  const advancedKey = useRef<string | null>(null);
  guideRef.current = guide;

  const isAuto = session?.mode === 'auto';
  const now = useNow(!!guide || !!session, 100);

  // Seed drafts once from the server data.
  useEffect(() => {
    if (!session || seeded.current) return;
    seeded.current = true;
    const d: Record<string, Draft> = {};
    for (const ex of session.exercises) {
      const { factor } = unitFor(ex.exercise);
      for (const s of ex.sets) {
        const target = s.targetReps ?? s.repMax;
        d[s.id] = {
          weight: (s.actualWeightKg ?? s.targetWeightKg)?.toString() ?? '',
          target: target != null ? Math.round(target / factor) : null,
          reps: s.actualReps != null ? Math.round(s.actualReps / factor) : target != null ? Math.round(target / factor) : null,
        };
      }
    }
    setDrafts(d);
  }, [session]);

  useEffect(() => {
    if (!session || session.status === 'completed') return;
    const prev = document.documentElement.style.backgroundColor;
    document.documentElement.style.backgroundColor = '#000';
    document.body.style.backgroundColor = '#000';
    return () => {
      document.documentElement.style.backgroundColor = prev;
      document.body.style.backgroundColor = '';
    };
  }, [session]);

  const draftOf = useCallback(
    (s: SetEntry): Draft => {
      const target = s.targetReps ?? s.repMax;
      return drafts[s.id] ?? {
        weight: s.targetWeightKg?.toString() ?? '',
        target,
        reps: s.actualReps ?? target,
      };
    },
    [drafts],
  );

  const patchDraft = (sid: string, p: Partial<Draft>, s: SetEntry) =>
    setDrafts((prev) => ({ ...prev, [sid]: { ...(prev[sid] ?? draftOf(s)), ...p } }));

  const findNextIncomplete = useCallback(
    (sess: Session, afterSetId?: string) => {
      const queue = flatQueue(sess);
      let start = 0;
      if (afterSetId) {
        const idx = queue.findIndex((q) => q.set.id === afterSetId);
        start = idx >= 0 ? idx + 1 : 0;
      }
      for (let i = start; i < queue.length; i++) {
        if (!queue[i].set.completed) return queue[i];
      }
      for (const q of queue) {
        if (!q.set.completed) return q;
      }
      return null;
    },
    [],
  );

  const startWork = useCallback(
    (ex: SessionExercise, set: SetEntry) => {
      const durationSec = workSecondsFor(ex, draftOf(set));
      setGuide({ kind: 'work', setId: set.id, startedAt: Date.now(), durationSec });
      setLogOpen(false);
    },
    [draftOf],
  );

  const completeSetAuto = useCallback(
    async (ex: SessionExercise, s: SetEntry) => {
      if (!session || autoBusy.current || s.completed) return;
      autoBusy.current = true;
      setBusySet(s.id);
      setRowError(null);
      try {
        const { factor } = unitFor(ex.exercise);
        const d = draftOf(s);
        const reps = d.reps ?? d.target ?? s.targetReps ?? s.repMax;
        const body: Record<string, unknown> = {
          targetReps: d.target != null ? Math.round(d.target * factor) : undefined,
          actualReps: Math.round(Math.max(1, reps) * factor),
          completed: true,
        };
        if (ex.exercise.weighted) {
          const w = num(d.weight);
          body.actualWeightKg = Number.isFinite(w) ? w : null;
        }
        const next = await api<Session>(`/workouts/${session.id}/sets/${s.id}`, { method: 'PATCH', body });
        setData(next);

        const restSec = ex.exercise.type === 'interval_cardio' ? 0 : ex.restSeconds;
        if (restSec > 0) {
          setGuide({ kind: 'rest', setId: s.id, startedAt: Date.now(), durationSec: restSec });
        } else {
          const following = findNextIncomplete(next, s.id);
          if (following) startWork(following.ex, following.set);
          else {
            setGuide(null);
            setSheet('finish');
          }
        }
      } catch (e) {
        setRowError({ id: s.id, msg: (e as Error).message });
        setGuide(null);
      } finally {
        autoBusy.current = false;
        setBusySet(null);
      }
    },
    [session, draftOf, setData, findNextIncomplete, startWork],
  );

  // Kick off / resume auto guide on first incomplete set.
  useEffect(() => {
    if (!session || session.status !== 'in_progress' || session.mode !== 'auto') return;
    if (guideRef.current) return;
    if (autoBusy.current) return;
    const next = findNextIncomplete(session);
    if (next) startWork(next.ex, next.set);
  }, [session, findNextIncomplete, startWork]);

  // Advance when work/rest timer hits 100% (once per phase).
  useEffect(() => {
    if (!session || !guide || session.mode !== 'auto') return;
    const progress = guideProgress(guide, now);
    if (progress < 100) return;
    const key = `${guide.kind}:${guide.setId}:${guide.startedAt}`;
    if (advancedKey.current === key || autoBusy.current) return;
    advancedKey.current = key;

    if (guide.kind === 'work') {
      const hit = flatQueue(session).find((q) => q.set.id === guide.setId);
      if (hit && !hit.set.completed) void completeSetAuto(hit.ex, hit.set);
      return;
    }

    // Rest finished → next set work.
    const following = findNextIncomplete(session, guide.setId);
    if (following) startWork(following.ex, following.set);
    else {
      setGuide(null);
      setSheet('finish');
    }
  }, [now, guide, session, completeSetAuto, findNextIncomplete, startWork]);

  async function saveRepField(ex: SessionExercise, s: SetEntry, field: 'targetReps' | 'actualReps', displayValue: number) {
    if (!session || s.completed) return;
    const { factor } = unitFor(ex.exercise);
    const stored = Math.round(displayValue * factor);
    if (field === 'targetReps') patchDraft(s.id, { target: displayValue }, s);
    else patchDraft(s.id, { reps: displayValue }, s);
    try {
      setData(await api<Session>(`/workouts/${session.id}/sets/${s.id}`, { method: 'PATCH', body: { [field]: stored } }));
    } catch (e) {
      setRowError({ id: s.id, msg: (e as Error).message });
    }
  }

  async function toggleSet(ex: SessionExercise, s: SetEntry) {
    if (!session || busySet) return;
    setRowError(null);
    const { factor, label } = unitFor(ex.exercise);
    setBusySet(s.id);
    try {
      if (s.completed) {
        setData(await api<Session>(`/workouts/${session.id}/sets/${s.id}`, { method: 'PATCH', body: { completed: false } }));
        if (isAuto) setGuide(null);
      } else {
        const d = draftOf(s);
        const reps = d.reps;
        if (reps == null || !Number.isFinite(reps) || reps <= 0) {
          setRowError({ id: s.id, msg: `Pick the ${label.toLowerCase()} you did first.` });
          setBusySet(null);
          return;
        }
        const body: Record<string, unknown> = {
          targetReps: d.target != null ? Math.round(d.target * factor) : undefined,
          actualReps: Math.round(reps * factor),
          completed: true,
        };
        if (ex.exercise.weighted) {
          const w = num(d.weight);
          body.actualWeightKg = Number.isFinite(w) ? w : null;
        }
        const next = await api<Session>(`/workouts/${session.id}/sets/${s.id}`, { method: 'PATCH', body });
        setData(next);
        if (isAuto) {
          const restSec = ex.exercise.type === 'interval_cardio' ? 0 : ex.restSeconds;
          if (restSec > 0) {
            setGuide({ kind: 'rest', setId: s.id, startedAt: Date.now(), durationSec: restSec });
          } else {
            const following = findNextIncomplete(next, s.id);
            if (following) startWork(following.ex, following.set);
            else setGuide(null);
          }
        } else if (ex.exercise.type !== 'interval_cardio' && ex.restSeconds > 0) {
          setGuide({ kind: 'rest', setId: s.id, startedAt: Date.now(), durationSec: ex.restSeconds });
          setLogOpen(false);
        }
      }
    } catch (e) {
      setRowError({ id: s.id, msg: (e as Error).message });
    }
    setBusySet(null);
  }

  async function addSet(ex: SessionExercise) {
    if (!session) return;
    try {
      const next = await api<Session>(`/workouts/${session.id}/exercises/${ex.exercise.id}/sets`, { method: 'POST' });
      const before = new Set(ex.sets.map((s) => s.id));
      const created = next.exercises.find((e) => e.exercise.id === ex.exercise.id)?.sets.find((s) => !before.has(s.id));
      if (created) {
        const { factor } = unitFor(ex.exercise);
        const target = created.targetReps ?? created.repMax;
        setDrafts((p) => ({
          ...p,
          [created.id]: {
            weight: created.targetWeightKg?.toString() ?? '',
            target: target != null ? Math.round(target / factor) : null,
            reps: created.actualReps != null ? Math.round(created.actualReps / factor) : target != null ? Math.round(target / factor) : null,
          },
        }));
      }
      setData(next);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function finish() {
    if (!session) return;
    setBusy(true);
    setErr(null);
    try {
      setData(await api<Session>(`/workouts/${session.id}/finish`, { body: { notes: notes.trim() || undefined } }));
      setSheet(null);
      setGuide(null);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  async function discard() {
    if (!session) return;
    setBusy(true);
    try {
      await api(`/workouts/${session.id}`, { method: 'DELETE' });
      router.replace('/dashboard');
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const activePair = useMemo(() => {
    if (!session || !guide) return null;
    return flatQueue(session).find((q) => q.set.id === guide.setId) ?? null;
  }, [session, guide]);

  if (loading && !session) {
    return (
      <div className="grid min-h-dvh place-items-center bg-black">
        <div className="relative grid h-12 w-12 place-items-center" role="status">
          <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/20" aria-hidden />
          <Spinner className="relative h-6 w-6 text-emerald-400" />
        </div>
      </div>
    );
  }
  if (!session) {
    return (
      <div className="mx-auto max-w-xl px-5 py-10">
        <Notice>{error ?? 'Workout not found.'}</Notice>
        <Link href="/dashboard" className="mt-4 inline-block font-semibold text-primary">Back to home</Link>
      </div>
    );
  }

  /* ---------- finished summary ---------- */
  if (session.status === 'completed') {
    const totalSec =
      session.durationSec ??
      (session.completedAt
        ? Math.max(0, Math.round((new Date(session.completedAt).getTime() - new Date(session.startedAt).getTime()) / 1000))
        : null);
    const rows = session.exercises.flatMap((e) => {
      const { factor, unit } = unitFor(e.exercise);
      return e.sets
        .filter((s) => s.completed)
        .map((s) => ({
          exercise: e.exercise.name,
          setNumber: s.setNumber,
          target: Math.round((s.targetReps ?? s.repMax) / factor),
          actual: Math.round((s.actualReps ?? 0) / factor),
          unit,
          weight: e.exercise.weighted ? s.actualWeightKg : null,
          rest: s.restSeconds,
          at: elapsedLabel(session.startedAt, s.completedAt),
        }));
    });

    return (
      <div className="mx-auto max-w-2xl px-4 pb-12 pt-8 sm:px-5">
        <div className="animate-rise">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-primary text-on-primary"><Check className="h-7 w-7" aria-hidden /></span>
          <h1 className="mt-5 text-4xl font-semibold">Workout done</h1>
          <p className="mt-1 text-muted">{session.name}</p>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-3">
          <Stat label="Sets" value={session.totals.setsDone} />
          <Stat label="Time" value={totalSec != null ? clock(totalSec) : '—'} />
          <Stat label="Lifted" value={session.totals.volume ? formatKg(session.totals.volume) : '0 kg'} />
        </div>

        <Surface className="mt-5 overflow-x-auto p-0">
          <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line/70 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <th className="px-3 py-3 font-semibold">Exercise</th>
                <th className="px-2 py-3 font-semibold">Set</th>
                <th className="px-2 py-3 font-semibold">Target</th>
                <th className="px-2 py-3 font-semibold">Actual</th>
                <th className="px-2 py-3 font-semibold">Weight</th>
                <th className="px-2 py-3 font-semibold">Rest</th>
                <th className="px-3 py-3 font-semibold">At</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-muted">No completed sets.</td>
                </tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={`${r.exercise}-${r.setNumber}-${i}`} className="border-b border-line/50 last:border-0">
                    <td className="max-w-[10rem] truncate px-3 py-2.5 font-medium">{r.exercise}</td>
                    <td className="num px-2 py-2.5 text-muted">{r.setNumber}</td>
                    <td className="num px-2 py-2.5">{r.target} {r.unit}</td>
                    <td className="num px-2 py-2.5 font-semibold">{r.actual} {r.unit}</td>
                    <td className="num px-2 py-2.5">{r.weight != null ? `${r.weight} kg` : '—'}</td>
                    <td className="num px-2 py-2.5">{r.rest != null ? clock(r.rest) : '—'}</td>
                    <td className="num px-3 py-2.5 text-muted">{r.at}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {session.notes && <p className="border-t border-line/60 px-3 py-3 text-muted">{session.notes}</p>}
        </Surface>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/dashboard" className="inline-flex h-12 items-center rounded-full bg-primary px-6 font-semibold text-on-primary">Back to home</Link>
          <Link href="/progress" className="inline-flex h-12 items-center rounded-full bg-soft px-6 font-semibold">See progress</Link>
        </div>
      </div>
    );
  }

  /* ---------- active logger ---------- */
  const { setsDone, setsTotal } = session.totals;
  const resting = guide?.kind === 'rest';
  const working = guide?.kind === 'work';
  const fill = guideProgress(guide, now);
  const left = guideLeft(guide, now);

  return (
    <div className="mx-auto min-h-dvh max-w-2xl bg-black px-3 pb-44 pt-2 text-zinc-300 sm:px-5">
      <header className="sticky top-0 z-20 -mx-3 mb-2 flex items-center gap-2 bg-black/95 px-3 py-2 sm:-mx-5 sm:px-5">
        <Link href="/dashboard" aria-label="Leave logger (progress is saved)" className="grid h-9 w-9 place-items-center rounded-full bg-zinc-900 text-zinc-400">
          <ArrowLeft className="h-4 w-4" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-sm font-semibold leading-tight text-zinc-500 sm:text-base">{session.name}</h1>
          {isAuto && <p className="text-[10px] uppercase tracking-wide text-emerald-600">Auto · hands-free sets</p>}
        </div>
        <button
          type="button"
          onClick={() => setLogOpen((v) => !v)}
          className="rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-400 ring-1 ring-zinc-800"
        >
          {logOpen ? 'Hide log' : 'Show log'}
        </button>
      </header>

      <section className="mb-4 rounded-3xl bg-zinc-950 px-4 py-5 text-center ring-1 ring-zinc-900">
        <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-zinc-600">Session time</p>
        <ElapsedClock since={session.startedAt} className="mt-2 block font-display text-5xl font-semibold leading-none tracking-tight text-white sm:text-6xl" />
        <p className="num mt-3 text-xs text-zinc-600">
          {setsDone} / {setsTotal} sets
        </p>
      </section>

      {/* Active set / rest hero — minimal interaction */}
      {guide && activePair && (
        <section className="mb-4 overflow-hidden rounded-3xl bg-zinc-950 ring-1 ring-zinc-900">
          <div className="relative px-4 py-6 text-center">
            <div
              className={cn(
                'pointer-events-none absolute inset-0 transition-[width] duration-100 ease-linear',
                guide.kind === 'work' ? 'bg-emerald-500/20' : 'bg-sky-500/15',
              )}
              style={{ width: `${fill}%` }}
              aria-hidden
            />
            <div className="relative">
              <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-zinc-500">
                {guide.kind === 'work' ? 'Working' : 'Rest'}
              </p>
              <h2 className="mt-2 font-display text-xl font-semibold text-white sm:text-2xl">{activePair.ex.exercise.name}</h2>
              <p className="mt-1 text-sm text-zinc-500">
                Set {activePair.set.setNumber}
                {guide.kind === 'work'
                  ? ` · ~${guide.durationSec}s work`
                  : ` · ${guide.durationSec}s rest`}
              </p>
              <p className="num mt-4 font-display text-6xl font-semibold tracking-tight text-white sm:text-7xl">
                {clock(left)}
              </p>
              <ProgressBar
                className={cn('mx-auto mt-4 h-2 max-w-xs bg-zinc-900', guide.kind === 'work' ? '[&>div]:bg-emerald-400' : '[&>div]:bg-sky-400')}
                value={fill}
              />
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {guide.kind === 'work' ? (
                  <Button
                    size="sm"
                    onClick={() => void completeSetAuto(activePair.ex, activePair.set)}
                    disabled={busySet === activePair.set.id}
                  >
                    Done early
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="bg-zinc-900 text-zinc-200 ring-zinc-700"
                    onClick={() => {
                      const following = findNextIncomplete(session, guide.setId);
                      if (following) startWork(following.ex, following.set);
                      else {
                        setGuide(null);
                        setSheet('finish');
                      }
                    }}
                  >
                    Skip rest
                  </Button>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {err && <div className="mb-2"><Notice>{err}</Notice></div>}

      <div
        className={cn(
          'space-y-2.5 transition-opacity duration-300',
          isAuto && !logOpen && (working || resting) ? 'pointer-events-none opacity-[0.22]' : 'opacity-100',
        )}
      >
        {session.exercises.map((ex) => {
          const u = unitFor(ex.exercise);
          const range = pickerRange(ex.exercise);
          return (
            <Surface key={ex.exercise.id} className="overflow-visible border-0 bg-zinc-950 p-3 ring-1 ring-zinc-900 sm:p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate font-display text-base font-semibold leading-snug text-zinc-200">{ex.exercise.name}</h2>
                  <HowToButton
                    className="mt-1.5 border-0 bg-zinc-900 text-emerald-400 ring-emerald-800/60 hover:bg-zinc-800"
                    onClick={() => setHowto(ex.exercise)}
                  />
                </div>
                <p className="shrink-0 text-[11px] text-zinc-600">
                  {ex.exercise.type === 'strength' ? `${ex.restSeconds}s rest` : u.label}
                </p>
              </div>

              <div className="mt-2 space-y-1.5">
                <div className="flex items-center gap-1.5 px-1 text-[10px] font-medium uppercase tracking-wide text-zinc-600 sm:gap-2">
                  <span className="w-5" />
                  <span className="w-14 text-center sm:w-16">Tgt</span>
                  {ex.exercise.weighted && <span className="w-14 text-center sm:w-16">Kg</span>}
                  <span className="w-14 text-center sm:w-16">Act</span>
                  <span className="w-9" />
                </div>
                {ex.sets.map((s) => {
                  const d = draftOf(s);
                  const locked = s.completed;
                  const isActive = guide?.setId === s.id;
                  const rowFill = locked ? 100 : isActive ? fill : 0;
                  return (
                    <div key={s.id}>
                      <div
                        className={cn(
                          'relative rounded-xl ring-1 transition-[box-shadow,ring-color] duration-300',
                          locked ? 'ring-emerald-800/80' : isActive ? 'ring-emerald-500/70' : 'ring-transparent',
                        )}
                      >
                        <div
                          className={cn(
                            'pointer-events-none absolute inset-y-0 left-0 overflow-hidden rounded-xl transition-[width] duration-100 ease-linear',
                            locked
                              ? 'bg-emerald-500/25'
                              : guide?.kind === 'rest' && isActive
                                ? 'bg-sky-500/20'
                                : 'bg-emerald-500/20',
                          )}
                          style={{ width: `${rowFill}%` }}
                          aria-hidden
                        />
                        <div className={cn('relative flex items-center gap-1.5 p-1.5 sm:gap-2', locked ? 'bg-emerald-950/40' : 'bg-zinc-900/80')}>
                          <span className="num grid h-8 w-5 shrink-0 place-items-center text-xs font-semibold text-zinc-600">{s.setNumber}</span>
                          <CircularRepPicker
                            value={d.target}
                            min={range.min}
                            max={range.max}
                            step={range.step}
                            maxTicks={8}
                            unit={range.unit}
                            disabled={locked}
                            aria-label={`Target ${u.label.toLowerCase()}, set ${s.setNumber}`}
                            onChange={(n) => saveRepField(ex, s, 'targetReps', n)}
                          />
                          {ex.exercise.weighted && (
                            <CircularRepPicker
                              value={(() => {
                                const w = num(d.weight);
                                return Number.isFinite(w) ? w : null;
                              })()}
                              min={0}
                              max={300}
                              step={2.5}
                              maxTicks={8}
                              decimals={1}
                              unit="kg"
                              disabled={locked}
                              aria-label={`Weight in kg, set ${s.setNumber}`}
                              onChange={(n) => patchDraft(s.id, { weight: String(n) }, s)}
                            />
                          )}
                          <CircularRepPicker
                            value={d.reps}
                            min={range.min}
                            max={range.max}
                            step={range.step}
                            maxTicks={8}
                            unit={range.unit}
                            disabled={locked}
                            aria-label={`Actual ${u.label.toLowerCase()}, set ${s.setNumber}`}
                            onChange={(n) => saveRepField(ex, s, 'actualReps', n)}
                          />
                          <button
                            type="button"
                            onClick={() => toggleSet(ex, s)}
                            disabled={busySet === s.id}
                            aria-pressed={locked}
                            aria-label={locked ? `Undo set ${s.setNumber}` : `Complete set ${s.setNumber}`}
                            className={cn(
                              'grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 transition duration-200 active:scale-95',
                              locked ? 'bg-emerald-500 text-black ring-emerald-400' : 'bg-zinc-950 text-zinc-500 ring-zinc-700 hover:text-zinc-200',
                            )}
                          >
                            {busySet === s.id ? <Spinner className="h-4 w-4" /> : <Check className="h-4 w-4" aria-hidden />}
                          </button>
                        </div>
                      </div>
                      {locked && s.restSeconds != null && (
                        <p className="num px-2 pt-0.5 text-[11px] text-zinc-600">Rested {clock(s.restSeconds)}</p>
                      )}
                      {isActive && !locked && (
                        <p className="num px-2 pt-0.5 text-[11px] text-emerald-500/80">
                          {guide?.kind === 'work' ? `Filling · ${clock(left)} left` : `Rest · ${clock(left)}`}
                        </p>
                      )}
                      {rowError?.id === s.id && <p className="px-2 pt-0.5 text-xs text-danger" role="alert">{rowError.msg}</p>}
                    </div>
                  );
                })}
              </div>

              {!isAuto && (
                <Button variant="ghost" size="sm" className="mt-1 text-zinc-500" onClick={() => addSet(ex)} icon={<Plus className="h-3.5 w-3.5" aria-hidden />}>
                  Add set
                </Button>
              )}
            </Surface>
          );
        })}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-900 bg-black/95 backdrop-blur">
        <div className="mx-auto max-w-2xl space-y-2 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 sm:px-5">
          {!guide && (
            <div className="flex items-center justify-center gap-2 text-zinc-500">
              <Timer className="h-4 w-4 text-emerald-400" aria-hidden />
              <ElapsedClock since={session.startedAt} className="text-lg font-semibold text-white" />
            </div>
          )}
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <p className="num mb-1.5 text-sm text-zinc-500">{setsDone} of {setsTotal} sets</p>
              <ProgressBar className="bg-zinc-900 [&>div]:bg-emerald-400" value={setsTotal ? (setsDone / setsTotal) * 100 : 0} />
            </div>
            <Button onClick={() => { setErr(null); setSheet('finish'); }} disabled={setsDone === 0}>Finish</Button>
          </div>
        </div>
      </div>

      <Sheet open={sheet === 'finish'} onClose={() => setSheet(null)} title="Finish workout?">
        <p className="text-muted">
          {setsDone} of {setsTotal} sets done. Unfinished sets are left out of your history.
        </p>
        <p className="mt-2 text-sm text-muted">
          Elapsed so far: <ElapsedClock since={session.startedAt} className="font-semibold text-ink" />
        </p>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm font-medium">Notes (optional)</span>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="How did it feel?"
            className="w-full resize-none rounded-xl bg-soft p-3 text-base ring-1 ring-transparent focus:ring-primary"
          />
        </label>
        {err && <div className="mt-3"><Notice>{err}</Notice></div>}
        <div className="mt-5 flex flex-col gap-2">
          <Button size="lg" loading={busy} onClick={finish}>Save workout</Button>
          <Button variant="ghost" onClick={() => setSheet('discard')}>Discard this workout</Button>
        </div>
      </Sheet>

      <Sheet open={sheet === 'discard'} onClose={() => setSheet(null)} title="Discard workout?">
        <p className="text-muted">Everything you logged in this workout will be deleted.</p>
        <div className="mt-5 flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={() => setSheet('finish')}>Go back</Button>
          <Button variant="danger" className="flex-1" loading={busy} onClick={discard}>Discard</Button>
        </div>
      </Sheet>

      <ExerciseHowToSheet exercise={howto} open={!!howto} onClose={() => setHowto(null)} />
    </div>
  );
}
