'use client';

import { useEffect, useState } from 'react';
import { CircularRepPicker, PickerHost } from '@/components/CircularRepPicker';
import { PHASE_RGB, PhaseRing, type Phase } from '@/components/PhaseRing';
import type { Send } from '@/components/SetEditor';
import { cn } from '@/lib/cn';
import { clock, unitFor } from '@/lib/format';
import type { Session, SessionExercise, SetEntry } from '@/lib/types';

/** `receivedAt` is when the session arrived, so the clock runs smoothly between refreshes. */
export function livePhase(s: Session, receivedAt: number, now: number, hasNext: boolean) {
  const t = s.timer;
  const elapsed = t ? t.elapsed + (t.paused ? 0 : Math.max(0, now - receivedAt) / 1000) : 0;
  const left = t ? Math.max(0, Math.ceil(t.durationSec - elapsed)) : 0;
  const phase: Phase = t ? t.kind : hasNext ? 'idle' : 'done';
  const label = !t
    ? hasNext
      ? 'Ready'
      : 'All sets done'
    : t.paused
      ? 'Paused'
      : t.kind === 'work'
        ? left
          ? 'Working'
          : 'Time’s up'
        : left
          ? 'Resting'
          : 'Rest over';
  return { phase, label, left, fill: t ? Math.min(100, (elapsed / t.durationSec) * 100) : 0 };
}

export function useNowTick() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/** What the user is doing right now: state, time, exercise, and the current set's numbers. */
export function LiveStage({
  session,
  receivedAt,
  hit,
  send,
}: {
  session: Session;
  receivedAt: number;
  hit: { ex: SessionExercise; set: SetEntry } | null;
  /** Left out while the user trains alone: then it is view only. */
  send?: Send;
}) {
  const now = useNowTick();
  const live = livePhase(session, receivedAt, now, !!hit);
  const { phase, left, fill } = live;
  const label = session.mode !== 'auto' && phase === 'idle' ? 'Workout time' : live.label;
  const { setsDone, setsTotal } = session.totals;
  const total = Math.max(0, (now - new Date(session.startedAt).getTime()) / 1000);
  const tint = PHASE_RGB[phase].a;
  const timed = phase === 'work' || phase === 'rest';
  const unit = hit ? unitFor(hit.ex.exercise) : null;
  const path = hit ? `/workouts/${session.id}/sets/${hit.set.id}` : '';
  const reps = hit && unit ? Math.round((hit.set.actualReps ?? hit.set.targetReps) / unit.factor) : 0;
  const kg = hit?.set.actualWeightKg ?? hit?.set.targetWeightKg ?? 0;
  const tile = 'flex flex-1 flex-col items-center gap-1.5 rounded-[22px] bg-white/[0.05] px-2 py-3 ring-1 ring-white/10';
  const caption = 'text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500';
  const big = 'num grid h-14 place-items-center font-display text-3xl font-semibold text-white';

  return (
    <section aria-label="Live" className="flex flex-col items-center">
      <PhaseRing
        phase={phase}
        fill={phase === 'done' ? 100 : timed ? fill : 0}
        overall={setsTotal ? (setsDone / setsTotal) * 100 : 0}
        className="!w-[min(68vw,17rem)]"
      >
        <div className="flex flex-col items-center">
          <span
            className="rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em]"
            style={{ color: `rgb(${tint})`, backgroundColor: `rgb(${tint} / 0.12)`, boxShadow: `inset 0 0 0 1px rgb(${tint} / 0.3)` }}
          >
            {label}
          </span>
          <span className="num mt-2 font-display text-6xl font-semibold leading-none tracking-tight text-white">
            {timed ? clock(left) : phase === 'done' ? `${setsDone}/${setsTotal}` : clock(total)}
          </span>
          <span className="num mt-2 text-xs text-zinc-500">
            {timed ? `Workout ${clock(total)}` : phase === 'idle' ? (session.mode === 'auto' ? 'Session time' : 'No timer') : 'Great work'}
          </span>
        </div>
      </PhaseRing>

      {hit && unit ? (
        <>
          {phase === 'rest' && <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.2em] text-sky-400">Up next</p>}
          <h2 className={cn('text-balance text-center text-2xl font-semibold leading-tight text-white', phase === 'rest' ? 'mt-1' : 'mt-4')}>
            {hit.ex.exercise.name}
          </h2>
          <p className="num mt-0.5 text-sm text-zinc-400">
            Set {hit.set.setNumber} of {hit.ex.sets.length}
          </p>

          <PickerHost className="mt-3 w-full">
            <div className="flex gap-2">
              <div className={tile}>
                <span className={caption}>Target {unit.unit}</span>
                <span className={big}>{Math.round(hit.set.targetReps / unit.factor)}</span>
              </div>
              <div className={tile}>
                <span className={caption}>Done {unit.unit}</span>
                {send ? (
                  <CircularRepPicker
                    aria-label={`${unit.label} done`}
                    unit={unit.unit}
                    value={reps}
                    onChange={(v) => send(path, 'PATCH', { actualReps: Math.round(v * unit.factor) })}
                    min={1}
                    max={unit.unit === 'sec' ? 300 : 50}
                    step={unit.unit === 'sec' ? 5 : 1}
                  />
                ) : (
                  <span className={big}>{reps}</span>
                )}
              </div>
              {hit.ex.exercise.weighted && (
                <div className={tile}>
                  <span className={caption}>Weight kg</span>
                  {send ? (
                    <CircularRepPicker
                      aria-label="Weight"
                      unit="kg"
                      value={kg}
                      onChange={(v) => send(path, 'PATCH', { actualWeightKg: v })}
                      min={0}
                      max={300}
                      step={2.5}
                      decimals={1}
                    />
                  ) : (
                    <span className={big}>{kg}</span>
                  )}
                </div>
              )}
            </div>
          </PickerHost>
        </>
      ) : (
        <p className="mt-4 text-sm text-zinc-400">Every set is logged. Finish the workout to save it.</p>
      )}
    </section>
  );
}
