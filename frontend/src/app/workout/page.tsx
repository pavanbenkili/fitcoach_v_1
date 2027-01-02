'use client';

import { ArrowLeft, BatteryLow, Check, ChevronDown, Flag, ListChecks, Pause, Play, Plus, SkipForward } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ForgeArt } from '@/components/ForgeArt';
import { CircularRepPicker, PickerHost, type PickerUnit } from '@/components/CircularRepPicker';
import { ExerciseHowToSheet, HowToButton } from '@/components/ExerciseHowToSheet';
import { TraineeLive } from '@/components/TraineeLive';
import { PHASE_RGB, PhaseRing, type Phase } from '@/components/PhaseRing';
import { Button, Notice, ProgressBar, Sheet, Spinner, Stat, Surface } from '@/components/ui';
import { actualEdits } from '@/lib/setRules';
import { readDayTargets } from '@/lib/setTargets';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { clock, formatKg, unitFor } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { useFetch } from '@/lib/hooks';
import { setPowerSave, usePowerSave } from '@/lib/powerSave';
import type { Exercise, SessionExercise, SetEntry, Session } from '@/lib/types';

interface Draft {
  weight: number | null;
  targetWeight: number | null;
  repsOverride?: boolean;
  weightOverride?: boolean;
  target: number | null;
  reps: number | null;
}

/** Work or rest countdown. `pausedAt` freezes it; `pausedMs` is the time already spent paused. */
type Guide = {
  kind: 'work' | 'rest';
  setId: string;
  startedAt: number;
  durationSec: number;
  pausedAt?: number;
  pausedMs?: number;
};

/** Seconds the countdown has actually run, not counting pauses. */
const guideElapsed = (guide: Guide, now: number) =>
  ((guide.pausedAt ?? now) - guide.startedAt - (guide.pausedMs ?? 0)) / 1000;

const num = (v: number | null) => v ?? NaN;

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
  const startMs = new Date(since).getTime();
  const now = useNow(true, 1000, startMs);
  const elapsed = Number.isFinite(startMs) ? Math.max(0, (now - startMs) / 1000) : 0;
  return <span className={cn('num tabular-nums', className)}>{clock(elapsed)}</span>;
}

/** Ticks every `ms`, lined up with `anchor` so a slow tick still changes exactly on the second. */
function useNow(active: boolean, ms: number, anchor = 0) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    let id = 0;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const since = Number.isFinite(anchor) ? (((t - anchor) % ms) + ms) % ms : 0;
      id = window.setTimeout(tick, ms - since + 5);
    };
    tick();
    return () => window.clearTimeout(id);
  }, [active, ms, anchor]);
  return now;
}

function guideProgress(guide: Guide | null, now: number): number {
  if (!guide) return 0;
  const elapsed = guideElapsed(guide, now);
  return Math.min(100, Math.max(0, (elapsed / Math.max(1, guide.durationSec)) * 100));
}

function guideLeft(guide: Guide | null, now: number): number {
  if (!guide) return 0;
  return Math.min(guide.durationSec, Math.max(0, Math.ceil(guide.durationSec - guideElapsed(guide, now))));
}

function pickerRange(ex: SessionExercise['exercise']): { min: number; max: number; step: number; unit: PickerUnit } {
  if (ex.type === 'steady_cardio') return { min: 5, max: 45, step: 5, unit: 'min' };
  if (ex.metric === 'time') return { min: 5, max: 300, step: 5, unit: 'sec' };
  return { min: 1, max: 50, step: 1, unit: 'reps' };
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
      <WorkoutRoute />
    </Suspense>
  );
}

/** Who is in control decides what this address shows. */
function WorkoutRoute() {
  const { me, loading, acting } = useAuth();
  const router = useRouter();
  const id = useSearchParams().get('id') ?? '';
  useEffect(() => {
    if (acting) router.replace('/trainer');
  }, [acting, router]);
  if (loading || acting) return null;
  if (me?.trainingNow && me.trainer) return <TraineeLive id={id} trainer={me.trainer.name} />;
  return <WorkoutScreen />;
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
  const [logOpen, setLogOpen] = useState(true);
  const [howto, setHowto] = useState<Exercise | null>(null);
  const seeded = useRef(false);
  const autoBusy = useRef(false);
  const guideRef = useRef<Guide | null>(null);
  /** Prevent the same work/rest phase from advancing more than once. */
  const advancedKey = useRef<string | null>(null);
  guideRef.current = guide;

  const isAuto = session?.mode === 'auto';
  const powerSave = usePowerSave();
  // Power saving redraws once a second instead of ten times; nothing ticks between phases.
  const paused = !!guide?.pausedAt;
  const now = useNow(!!guide && !paused, powerSave ? 1000 : 100, guide ? guide.startedAt + (guide.pausedMs ?? 0) : 0);

  // Seed drafts once from the server data.
  useEffect(() => {
    if (!session || seeded.current) return;
    seeded.current = true;
    const d: Record<string, Draft> = {};
    const targets=session.planDayId?readDayTargets(session.planDayId,session.exercises.map(ex=>ex.exercise.id)):{};
    for (const ex of session.exercises) {
      const { factor } = unitFor(ex.exercise);
      for (const s of ex.sets) {
        const planned=targets[ex.exercise.id]?.[s.setNumber-1];
        const target=s.completed?s.targetReps:planned?.reps??s.targetReps??s.repMax;
        const actual=s.completed||s.actualReps!==s.targetReps?s.actualReps:null;
        let saved:Draft|null=null;
        try{saved=JSON.parse(localStorage.getItem(`fitcoach_draft_${session.id}_${s.id}`)??'null')}catch{}
        d[s.id] = !s.completed&&saved?saved:{
          weight: s.actualWeightKg,
          targetWeight: planned?planned.weight:s.targetWeightKg,
          target: Math.round(target/factor),
          reps: actual!=null&&actual>0?Math.round(actual/factor):null,
        };
      }
    }
    setDrafts(d);
  }, [session]);

  useEffect(() => {
    if (!session || session.status === 'completed') return;
    const prev = document.documentElement.style.backgroundColor;
    document.documentElement.style.backgroundColor = logOpen ? 'rgb(var(--bg))' : '#000';
    document.body.style.backgroundColor = logOpen ? 'rgb(var(--bg))' : '#000';
    return () => {
      document.documentElement.style.backgroundColor = prev;
      document.body.style.backgroundColor = '';
    };
  }, [session,logOpen]);

  const draftOf = useCallback(
    (s: SetEntry): Draft => {
      const target = s.targetReps ?? s.repMax;
      return !s.completed && drafts[s.id] ? drafts[s.id] : {
        weight: s.actualWeightKg,
        targetWeight: drafts[s.id]?.targetWeight ?? s.targetWeightKg,
        target: drafts[s.id]?.target??target,
        reps: s.completed ? drafts[s.id]?.reps ?? s.actualReps : null,
      };
    },
    [drafts],
  );

  function editActual(ex:SessionExercise,s:SetEntry,field:'reps'|'weight',value:number|null){
    setDrafts(prev=>{
      const edits=actualEdits(ex.sets,s,row=>prev[row.id]??draftOf(ex.sets.find(item=>item.id===row.id)!),field,value);
      if(session)for(const [sid,draft] of Object.entries(edits)){try{localStorage.setItem(`fitcoach_draft_${session.id}_${sid}`,JSON.stringify(draft))}catch{}}
      return {...prev,...edits};
    });
    setRowError(null);
  }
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
      setLogOpen(true);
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
        const reps = d.reps;
        if(reps==null||reps<=0||(ex.exercise.weighted&&d.weight==null)){setLogOpen(true);setRowError({id:s.id,msg:'Enter actual reps and weight (if required) before completing the set.'});return;}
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

        if (!isAuto) {
          setGuide(null);
          if (!findNextIncomplete(next, s.id)) setSheet('finish');
          return;
        }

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
    [session, isAuto, draftOf, setData, findNextIncomplete, startWork],
  );

  /** Where to carry on: after the set done last, so moving to another exercise stays there. */
  const resumeFrom = useCallback(
    (sess: Session) => {
      const done = flatQueue(sess).filter((q) => q.set.completed && q.set.completedAt);
      done.sort((a, b) => new Date(a.set.completedAt!).getTime() - new Date(b.set.completedAt!).getTime());
      return findNextIncomplete(sess, done[done.length - 1]?.set.id);
    },
    [findNextIncomplete],
  );

  // A set timer whose set is already done (or gone) would leave "Done set" doing nothing.
  useEffect(() => {
    if (!session || guide?.kind !== 'work' || autoBusy.current) return;
    if (!flatQueue(session).some((q) => q.set.id === guide.setId && !q.set.completed)) setGuide(null);
  }, [session, guide]);

  // Kick off / resume auto guide where the workout was left.
  useEffect(() => {
    if (!session || session.status !== 'in_progress' || session.mode !== 'auto') return;
    if (guideRef.current) return;
    if (autoBusy.current) return;
    const next = resumeFrom(session);
    if (next) startWork(next.ex, next.set);
  }, [session, resumeFrom, startWork]);

  // Advance when work/rest timer hits 100% (once per phase).
  useEffect(() => {
    if (!session || !guide) return;
    const progress = guideProgress(guide, now);
    if (progress < 100) return;
    const key = `${guide.kind}:${guide.setId}:${guide.startedAt}`;
    if (advancedKey.current === key || autoBusy.current) return;

    if (session.mode !== 'auto') return;
    advancedKey.current = key;

    if (guide.kind === 'work') {
      const hit = flatQueue(session).find((q) => q.set.id === guide.setId);
      if (hit && !hit.set.completed) {setLogOpen(true);setRowError({id:hit.set.id,msg:'Time is up. Confirm your actual results to complete the set.'});}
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

  // Phase change → distinct vibration; final 3 seconds → a tick each second.
  const phaseKey = guide ? `${guide.kind}:${guide.setId}:${guide.startedAt}` : null;
  useEffect(() => {
    if (!phaseKey) return;
    haptic(phaseKey.startsWith('work') ? [60, 50, 60] : [120]);
  }, [phaseKey]);
  const leftNow = guideLeft(guide, now);
  const tickedAt = useRef<string | null>(null);
  useEffect(() => {
    if (!phaseKey || leftNow < 1 || leftNow > 3) return;
    const k = `${phaseKey}:${leftNow}`;
    if (tickedAt.current === k) return;
    tickedAt.current = k;
    haptic(15);
  }, [phaseKey, leftNow]);

  // Keep the screen awake while training (Screen Wake Lock API).
  const training = !!session && session.status === 'in_progress';
  // Power saving lets the screen sleep between phases, and keeps it on only while a timer runs.
  const keepAwake = training && (!powerSave || (!!guide && !paused));
  useEffect(() => {
    if (!keepAwake || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let alive = true;
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {
        /* denied or unsupported — fine */
      }
    };
    void request();
    const onVisible = () => {
      if (alive && document.visibilityState === 'visible') void request();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => {});
    };
  }, [keepAwake]);

  async function saveRepField(ex: SessionExercise, s: SetEntry, field: 'targetReps' | 'actualReps', displayValue: number) {
    if(!session||session.status==='completed')return;
    if(field==='actualReps')editActual(ex,s,'reps',displayValue);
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
        if (reps == null || !Number.isFinite(reps) || reps <= 0 || (ex.exercise.weighted && d.weight==null)) {
          setRowError({ id: s.id, msg: `Enter the actual ${label.toLowerCase()}${ex.exercise.weighted?' and weight':''} first.` });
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
        } else if (!findNextIncomplete(next, s.id)) {
          setSheet('finish');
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
            weight: draftOf(ex.sets[0]).weight,
            targetWeight: draftOf(ex.sets[0]).targetWeight,
            target: draftOf(ex.sets[0]).target ?? Math.round(target/factor),
            reps: draftOf(ex.sets[0]).reps,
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
      for(const {set} of flatQueue(session)){try{localStorage.removeItem(`fitcoach_draft_${session.id}_${set.id}`)}catch{}}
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
      for(const {set} of flatQueue(session)){try{localStorage.removeItem(`fitcoach_draft_${session.id}_${set.id}`)}catch{}}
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
          ex: e,
          set: s,
          exercise: e.exercise.name,
          setNumber: s.setNumber,
          target: Math.round((s.targetReps??s.repMax)/factor),
          actual: s.actualReps==null?null:Math.round(s.actualReps/factor),
          unit,
          weight: e.exercise.weighted ? s.actualWeightKg : null,
          rest: s.restSeconds,
          at: elapsedLabel(session.startedAt, s.completedAt),
        }));
    });

    return (
      <div className="mx-auto max-w-2xl px-4 pb-12 pt-8 sm:px-5">
        <div className="animate-rise">
          <span className="btn-3d-primary grid h-14 w-14 place-items-center rounded-full text-on-primary"><Check className="h-7 w-7" aria-hidden /></span>
          <h1 className="mt-5 text-4xl font-semibold">Workout done</h1>
          <p className="mt-1 text-muted">{session.name}</p>
        </div>
        <div className="mt-6 grid grid-cols-3 gap-3">
          <Stat label="Sets" value={session.totals.setsDone} />
          <Stat label="Time" value={totalSec != null ? clock(totalSec) : '—'} />
          <Stat label="Lifted" value={session.totals.volume ? formatKg(session.totals.volume) : '0 kg'} />
        </div>

        <PickerHost className="mt-5">
        <Surface className="overflow-x-auto p-0">
          <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line/70 text-[11px] font-semibold uppercase tracking-wide text-muted">
                <th className="px-3 py-3 font-semibold">Exercise</th>
                <th className="px-2 py-3 font-semibold">Set</th>
                <th className="px-2 py-3 font-semibold">Target</th>
                <th className="px-2 py-3 font-semibold">Actual</th>
                <th className="px-2 py-3 font-semibold">Target kg</th><th className="px-2 py-3 font-semibold">Actual kg</th>
                {session.mode === 'auto' && <th className="px-2 py-3 font-semibold">Rest</th>}
                <th className="px-3 py-3 font-semibold">At</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={session.mode === 'auto' ? 8 : 7} className="px-3 py-6 text-center text-muted">No completed sets.</td>
                </tr>
              ) : (
                rows.map((r, i) => {
                  const range = pickerRange(r.ex.exercise);
                  return (
                  <tr key={r.set.id ?? `${r.exercise}-${r.setNumber}-${i}`} className="border-b border-line/50 last:border-0">
                    <td className="max-w-[10rem] truncate px-3 py-2.5 font-medium">
                      {r.exercise}
                      {rowError?.id === r.set.id && <span className="block text-xs font-normal text-danger" role="alert">{rowError.msg}</span>}
                    </td>
                    <td className="num px-2 py-2.5 text-muted">{r.setNumber}</td>
                    <td className="px-2 py-1.5">
                      <CircularRepPicker
                        value={r.target}
                        disabled
                        min={range.min}
                        max={range.max}
                        step={range.step}
                        unit={range.unit}
                        aria-label={`Target ${r.unit}, ${r.exercise} set ${r.setNumber}`}
                        onChange={(n) => saveRepField(r.ex, r.set, 'targetReps', n)}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <CircularRepPicker
                        value={r.actual}
                        disabled
                        min={range.min}
                        max={range.max}
                        step={range.step}
                        unit={range.unit}
                        aria-label={`Actual ${r.unit}, ${r.exercise} set ${r.setNumber}`}
                        onChange={(n) => saveRepField(r.ex, r.set, 'actualReps', n)}
                      />
                    </td>
                    <td className="num px-2 py-2.5">{r.set.targetWeightKg??draftOf(r.set).targetWeight??'—'}</td>
                    <td className="num px-2 py-2.5">{r.weight != null ? `${r.weight} kg` : '—'}</td>
                    {session.mode === 'auto' && <td className="num px-2 py-2.5">{r.rest != null ? clock(r.rest) : '—'}</td>}
                    <td className="num px-3 py-2.5 text-muted">{r.at}</td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
          {session.notes && <p className="border-t border-line/60 px-3 py-3 text-muted">{session.notes}</p>}
        </Surface>
        </PickerHost>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/dashboard" className="btn-3d-primary pressable inline-flex h-12 items-center rounded-full px-6 font-semibold text-on-primary">Back to home</Link>
          <Link href="/progress" className="btn-3d-secondary pressable inline-flex h-12 items-center rounded-full px-6 font-semibold">See progress</Link>
        </div>
      </div>
    );
  }

  /* ---------- active logger ---------- */
  const { setsDone, setsTotal } = session.totals;
  const fill = guideProgress(guide, now);
  const left = guideLeft(guide, now);
  const overall = setsTotal ? (setsDone / setsTotal) * 100 : 0;
  const upNext = guide ? null : resumeFrom(session);
  const current = activePair ?? upNext;
  const phase: Phase = guide ? guide.kind : upNext ? 'idle' : 'done';
  /** The one set that can be ticked in the log: the one being worked on, or next after a rest. */
  const workingId = guide?.kind === 'rest' ? undefined : current?.set.id;
  const urgent = !!guide && !paused && left > 0 && left <= 3;
  const timeUp = guide?.kind === 'work' && left === 0;
  const nextAfterRest = guide?.kind === 'rest' ? findNextIncomplete(session, guide.setId) : null;
  const tint = PHASE_RGB[phase].a;

  const PHASE_LABEL: Record<Phase, string> = {
    work: paused ? 'Paused' : timeUp ? 'Time’s up' : 'Working',
    rest: paused ? 'Paused' : 'Resting',
    idle: !isAuto ? 'Workout time' : setsDone ? 'Ready' : 'Get ready',
    done: 'All sets done',
  };

  // Pauses only the set or rest countdown; the workout's total time keeps running.
  const togglePause = () => {
    haptic(10);
    setGuide((g) => {
      if (!g) return g;
      if (!g.pausedAt) return { ...g, pausedAt: Date.now() };
      return { ...g, pausedAt: undefined, pausedMs: (g.pausedMs ?? 0) + Date.now() - g.pausedAt };
    });
  };
  const PauseIcon = paused ? Play : Pause;

  const skipRest = () => {
    if (!guide) return;
    const following = findNextIncomplete(session, guide.setId);
    if (following) startWork(following.ex, following.set);
    else {
      setGuide(null);
      if (isAuto) setSheet('finish');
    }
  };
  const openFinish = () => {
    setErr(null);
    setSheet('finish');
  };

  const action =
    phase === 'work' && activePair
      ? { label: 'Done set', icon: Check, onClick: () => void completeSetAuto(activePair.ex, activePair.set), busy: busySet === activePair.set.id }
      : phase === 'rest'
        ? { label: 'Skip rest', icon: SkipForward, onClick: skipRest, busy: false }
        : phase === 'idle' && upNext && !isAuto
          ? { label: 'Done set', icon: Check, onClick: () => void completeSetAuto(upNext.ex, upNext.set), busy: busySet === upNext.set.id }
          : phase === 'idle' && upNext
          ? { label: setsDone ? 'Start next set' : 'Start first set', icon: Play, onClick: () => startWork(upNext.ex, upNext.set), busy: false }
          : { label: 'Finish workout', icon: Flag, onClick: openFinish, busy: false };
  const ActionIcon = action.icon;

  return (
    <div className={cn("relative min-h-dvh overflow-x-hidden",logOpen?"bg-bg text-ink":"bg-black text-zinc-300")}>
      {/* Phase lighting: the whole screen glows green while working, blue while resting. */}
      {!powerSave && (['work', 'rest', 'idle', 'done'] as Phase[]).map((p) => (
        <div
          key={p}
          aria-hidden
          className="pointer-events-none fixed inset-0 transition-opacity duration-700"
          style={{
            opacity: phase === p ? 1 : 0,
            background: `radial-gradient(75% 55% at 50% 40%, rgb(${PHASE_RGB[p].a} / ${p === 'idle' ? 0.07 : 0.2}), transparent 70%), radial-gradient(60% 40% at 50% 110%, rgb(${PHASE_RGB[p].b} / ${p === 'idle' ? 0.05 : 0.16}), transparent 70%)`,
          }}
        />
      ))}

      <header className="relative z-20 mx-auto flex max-w-2xl items-center gap-2 px-3 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] sm:px-5">
        <Link
          href="/dashboard"
          aria-label="Leave logger (progress is saved)"
          className="pressable grid h-10 w-10 place-items-center rounded-full bg-soft text-ink ring-1 ring-line backdrop-blur"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className={cn("truncate font-display text-sm font-semibold leading-tight sm:text-base", logOpen?"text-ink":"text-zinc-200")}>{session.name}</h1>
          <p className="num text-[11px] text-muted">
            <ElapsedClock since={session.startedAt} /> · {setsDone}/{setsTotal} sets{isAuto ? ' · With timer' : ' · No timer'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPowerSave(!powerSave)}
          aria-pressed={powerSave}
          aria-label="Power saving mode"
          title="Power saving mode"
          className={cn(
            'pressable grid h-10 w-10 shrink-0 place-items-center rounded-full ring-1',
            powerSave ? 'bg-amber-400 text-black ring-amber-300' : 'bg-white/[0.06] text-zinc-300 ring-white/10',
          )}
        >
          <BatteryLow className="h-4 w-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => setLogOpen((v) => !v)}
          aria-expanded={logOpen}
          className={cn(
            'pressable inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold ring-1 backdrop-blur',
            logOpen ? 'bg-primary text-on-primary ring-primary' : 'bg-white/[0.06] text-zinc-300 ring-white/10',
          )}
        >
          {logOpen ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ListChecks className="h-4 w-4" aria-hidden />}
          {logOpen ? 'Timer' : 'Log'}
        </button>
        {setsDone > 0 && (
          <button
            type="button"
            onClick={openFinish}
            className="pressable inline-flex h-10 items-center rounded-full bg-white/[0.06] px-3.5 text-xs font-semibold text-zinc-300 ring-1 ring-white/10 backdrop-blur"
          >
            Finish
          </button>
        )}
      </header>

      <AnimatePresence mode="wait" initial={false}>
        {!logOpen ? (
          /* ---------------- Focus: only the timer ---------------- */
          <motion.main
            key="focus"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="relative z-10 mx-auto flex min-h-[calc(100dvh-4.5rem-env(safe-area-inset-top))] max-w-md flex-col items-center justify-center px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
          >
            <PhaseRing phase={phase} fill={phase === 'done' ? 100 : phase === 'idle' ? 0 : fill} overall={overall} urgent={urgent}>
              <div className="flex flex-col items-center">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={PHASE_LABEL[phase]}
                    initial={{ opacity: 0, y: 8, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.9 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em]"
                    style={{ color: `rgb(${tint})`, backgroundColor: `rgb(${tint} / 0.12)`, boxShadow: `inset 0 0 0 1px rgb(${tint} / 0.3)` }}
                  >
                    <span
                      className={cn('h-1.5 w-1.5 rounded-full', (phase === 'work' || phase === 'rest') && 'animate-pulse')}
                      style={{ backgroundColor: `rgb(${tint})` }}
                      aria-hidden
                    />
                    {PHASE_LABEL[phase]}
                  </motion.span>
                </AnimatePresence>

                <div className="mt-3 h-[4.5rem] sm:h-20" aria-live="off">
                  {phase === 'work' || phase === 'rest' ? (
                    <motion.span
                      key={urgent ? left : 'steady'}
                      initial={urgent ? { scale: 1.25, opacity: 0.6 } : false}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                      className="num block font-display text-[4.25rem] font-semibold leading-none tracking-tight text-white sm:text-7xl"
                      style={urgent ? { color: `rgb(${tint})`, textShadow: `0 0 24px rgb(${tint} / 0.6)` } : undefined}
                    >
                      {clock(left)}
                    </motion.span>
                  ) : phase === 'idle' ? (
                    <ElapsedClock
                      since={session.startedAt}
                      className="block font-display text-[4.25rem] font-semibold leading-none tracking-tight text-white sm:text-7xl"
                    />
                  ) : (
                    <span className="num block font-display text-[4.25rem] font-semibold leading-none tracking-tight text-white sm:text-7xl">
                      {setsDone}/{setsTotal}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted">
                  {phase === 'work'
                    ? timeUp
                      ? 'Tap Done set when finished'
                      : `of ${clock(guide!.durationSec)} set`
                    : phase === 'rest'
                      ? 'Breathe · recover'
                      : phase === 'idle'
                        ? isAuto ? 'Session time' : 'Total time'
                        : 'Great work'}
                </p>
              </div>
            </PhaseRing>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${phase}:${current?.set.id ?? 'none'}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="mt-7 min-h-[4.5rem] text-center"
              >
                {phase === 'rest' ? (
                  nextAfterRest ? (
                    <>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">Up next</p>
                      <h2 className="mt-1 font-display text-2xl font-semibold text-white">{nextAfterRest.ex.exercise.name}</h2>
                      <p className="num mt-0.5 text-sm text-zinc-400">
                        Set {nextAfterRest.set.setNumber} of {nextAfterRest.ex.sets.length}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-zinc-400">That was the last set.</p>
                  )
                ) : current ? (
                  <>
                    <h2 className="font-display text-2xl font-semibold text-white">{current.ex.exercise.name}</h2>
                    <p className="num mt-0.5 text-sm text-zinc-400">
                      Set {current.set.setNumber} of {current.ex.sets.length}
                      {current.ex.exercise.weighted && draftOf(current.set).weight ? ` · ${draftOf(current.set).weight} kg` : ''}
                      {draftOf(current.set).target != null ? ` · ${draftOf(current.set).target} ${unitFor(current.ex.exercise).unit}` : ''}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-zinc-400">Every set is logged. Save the workout when you’re ready.</p>
                )}
              </motion.div>
            </AnimatePresence>

            <button
              type="button"
              onClick={action.onClick}
              disabled={action.busy}
              className="btn-tint pressable mt-5 inline-flex h-16 w-full max-w-xs items-center justify-center gap-2 rounded-full text-lg font-semibold text-black disabled:opacity-60"
              style={{ '--tint': tint } as CSSProperties}
            >
              {action.busy ? <Spinner className="h-5 w-5 text-black" /> : <ActionIcon className="h-5 w-5" aria-hidden />}
              {action.label}
            </button>

            {guide && (
              <button
                type="button"
                onClick={togglePause}
                className="pressable mt-3 inline-flex h-12 w-full max-w-xs items-center justify-center gap-2 rounded-full bg-white/[0.08] text-base font-semibold text-white ring-1 ring-white/15"
              >
                <PauseIcon className="h-5 w-5" aria-hidden />
                {paused ? 'Resume timer' : 'Pause timer'}
              </button>
            )}
            {guide && paused && (
              <p className="num mt-2 text-xs text-muted">
                Workout time <ElapsedClock since={session.startedAt} />
              </p>
            )}

            {current && phase !== 'rest' && (
              <HowToButton
                className="mt-4 border-0 bg-white/[0.05] text-zinc-400 ring-white/10 hover:bg-white/10"
                onClick={() => setHowto(current.ex.exercise)}
              />
            )}
            {rowError && <p className="mt-3 text-center text-sm text-danger" role="alert">{rowError.msg}</p>}
            {err && <div className="mt-3 w-full"><Notice>{err}</Notice></div>}
          </motion.main>
        ) : (
          /* ---------------- Log: full set list on demand ---------------- */
          <motion.main
            key="log"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="relative z-10 mx-auto max-w-2xl px-3 pb-[calc(10rem+env(safe-area-inset-bottom))] sm:px-5"
          >
            <section className="mb-3 rounded-[20px] border border-line bg-surface p-3">
              <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-wide text-primary">{phase==='rest'?'Up next':'Current exercise'}</p><h2 className="text-xl font-bold">{(nextAfterRest??current)?.ex.exercise.name??session.name}</h2>{(nextAfterRest??current)&&<p className="text-sm text-muted">Set {(nextAfterRest??current)!.set.setNumber} of {(nextAfterRest??current)!.ex.sets.length}</p>}</div><ForgeArt className="w-24 shrink-0"/></div>
              <button type="button" onClick={()=>setLogOpen(false)} aria-label="Open full timer" className="mt-2 flex w-full items-center gap-2 rounded-xl bg-soft p-2 text-left"><span className="flex-1 text-xs font-bold uppercase text-muted">{PHASE_LABEL[phase]}</span><span className="num text-xl font-bold text-primary">{guide?clock(left):<ElapsedClock since={session.startedAt}/>}</span></button>
            </section>

            {err && <div className="mb-2"><Notice>{err}</Notice></div>}

            <div className="space-y-2.5">
              {[...session.exercises].sort((a,b)=>Number(b.exercise.id===(nextAfterRest??current)?.ex.exercise.id)-Number(a.exercise.id===(nextAfterRest??current)?.ex.exercise.id)).map((ex) => {
                const u = unitFor(ex.exercise);
                const range = pickerRange(ex.exercise);
                return (
                  <section
                    key={ex.exercise.id}
                    className="rounded-[22px] bg-surface p-3 ring-1 ring-line sm:p-4"
                    style={{ boxShadow: 'inset 0 1px 0 rgb(255 255 255 / 0.05), 0 10px 30px -14px rgb(0 0 0 / 0.9)' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="truncate font-display text-base font-semibold leading-snug text-ink">{ex.exercise.name}</h2>
                        <HowToButton
                          className="mt-1.5 border-0 bg-white/[0.05] text-emerald-400 ring-emerald-800/60 hover:bg-white/10"
                          onClick={() => setHowto(ex.exercise)}
                        />
                      </div>
                      <p className="shrink-0 text-[11px] text-muted">
                        {isAuto && ex.exercise.type === 'strength' ? `${ex.restSeconds}s rest` : u.label}
                      </p>
                    </div>

                    <div className="mt-2 space-y-1.5">
                      <div className={cn('grid items-center gap-1 px-1 text-[9px] font-medium text-muted text-center',ex.exercise.weighted?'grid-cols-[20px_repeat(4,minmax(0,1fr))_36px]':'grid-cols-[20px_repeat(2,minmax(0,1fr))_36px]')}>
                        <span>SET</span><span>TGT {range.unit.toUpperCase()}</span><span>ACT {range.unit.toUpperCase()}</span>{ex.exercise.weighted&&<><span>TGT KG</span><span>ACT KG</span></>}<span/>
                      </div>
                      {ex.sets.map((s) => {
                        const d = draftOf(s);
                        const locked = s.completed;
                        const isActive = s.id === workingId;
                        const rowFill = locked ? 100 : isActive ? fill : 0;
                        return (
                          <PickerHost key={s.id}>
                            <div
                              className={cn(
                                'relative overflow-hidden rounded-2xl ring-1 transition-[box-shadow,ring-color] duration-300',
                                locked ? 'ring-primary/35' : isActive ? 'ring-primary' : 'ring-line/70',
                              )}
                            >
                              <div
                                className={cn(
                                  'pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-100 ease-linear',
                                  locked ? 'bg-primary/10' : 'bg-primary/10',
                                )}
                                style={{ width: `${rowFill}%` }}
                                aria-hidden
                              />
                              <div className={cn('relative grid items-center gap-1 p-1 text-center',ex.exercise.weighted?'grid-cols-[20px_repeat(4,minmax(0,1fr))_36px]':'grid-cols-[20px_repeat(2,minmax(0,1fr))_36px]',locked?'bg-primary-soft/30':isActive?'bg-primary-soft/20':'')}>
                                <span className="num text-xs font-bold text-muted">{s.setNumber}</span>
                                <CircularRepPicker value={d.target} disabled unit={range.unit} aria-label={`${ex.exercise.name} set ${s.setNumber} target`} onChange={()=>{}}/>
                                <CircularRepPicker value={d.reps} disabled={locked} min={range.min} max={range.max} step={range.step} unit={range.unit} aria-label={`${ex.exercise.name} set ${s.setNumber} actual ${range.unit}`} onChange={n=>editActual(ex,s,'reps',n)} onClear={()=>editActual(ex,s,'reps',null)}/>
                                {ex.exercise.weighted&&<><CircularRepPicker value={d.targetWeight} disabled unit="kg" decimals={1} aria-label={`${ex.exercise.name} set ${s.setNumber} target kg`} onChange={()=>{}}/><CircularRepPicker value={d.weight} disabled={locked} unit="kg" min={0} max={300} step={2.5} decimals={1} aria-label={`${ex.exercise.name} set ${s.setNumber} actual kg`} onChange={n=>editActual(ex,s,'weight',n)} onClear={()=>editActual(ex,s,'weight',null)}/></>}
                                {locked||s.id===workingId?<button type="button" aria-label={locked?`Undo set ${s.setNumber}`:`Complete set ${s.setNumber}`} disabled={!!busySet} onClick={()=>void toggleSet(ex,s)} className={cn('grid h-9 w-9 place-items-center rounded-full border border-primary',locked?'bg-primary text-on-primary':'text-primary')}>{busySet===s.id?<Spinner className="h-4 w-4"/>:<Check className="h-4 w-4"/>}</button>:<span/>}
                              </div>
                            </div>
                            {locked && s.restSeconds != null && (
                              <p className="num px-2 pt-0.5 text-[11px] text-muted">Rested {clock(s.restSeconds)}</p>
                            )}
                            {rowError?.id === s.id && <p className="px-2 pt-0.5 text-xs text-danger" role="alert">{rowError.msg}</p>}
                          </PickerHost>
                        );
                      })}
                    </div>

                    <p className="mt-2 text-xs text-muted">Set 1 fills untouched actual values. Confirm each set separately.</p>
                    {!isAuto && (
                      <Button variant="ghost" size="sm" className="mt-1 text-muted hover:bg-white/5" onClick={() => addSet(ex)} icon={<Plus className="h-3.5 w-3.5" aria-hidden />}>
                        Add set
                      </Button>
                    )}
                  </section>
                );
              })}
            </div>
          </motion.main>
        )}
      </AnimatePresence>

      {logOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.06] bg-surface/95 backdrop-blur-xl">
          <div className="mx-auto max-w-2xl space-y-2 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 sm:px-5">
            <div className="flex items-center gap-2"><span className="num text-xs font-bold text-muted">{setsDone}/{setsTotal} sets</span><ProgressBar className="flex-1" value={overall}/><button type="button" onClick={openFinish} disabled={setsDone===0} className="text-xs font-bold text-primary disabled:opacity-40">Finish</button></div>
            <div className="flex gap-2"><Button className="min-w-0 flex-1 !rounded-xl" onClick={action.onClick} loading={action.busy}>{action.label}</Button>{guide&&<Button variant="secondary" size="sm" onClick={togglePause}>{paused?'Resume':'Pause'}</Button>}{guide?.kind==='rest'&&<Button variant="secondary" size="sm" onClick={()=>setGuide(g=>g?{...g,durationSec:g.durationSec+15}:g)}>+15s</Button>}</div>
          </div>
        </div>
      )}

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
            className="well-3d w-full resize-none rounded-2xl p-3 text-base ring-1 ring-transparent focus:ring-primary"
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
