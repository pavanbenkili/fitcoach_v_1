'use client';

import { Check, Play, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CircularRepPicker, PickerHost } from '@/components/CircularRepPicker';
import { AddExercise, type Send } from '@/components/SetEditor';
import { cn } from '@/lib/cn';
import { unitFor } from '@/lib/format';
import type { Session, SessionExercise } from '@/lib/types';

/** One card per exercise, swiped sideways. The dots show where you are. */
export function ExercisePager({
  session,
  traineeId,
  send,
  workingId,
  currentExerciseId,
  onDone,
  onMove,
}: {
  session: Session;
  traineeId: string;
  send: Send;
  workingId?: string;
  currentExerciseId?: string;
  onDone: (setId: string) => void;
  onMove: (setId: string) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const count = session.exercises.length;

  const goTo = (i: number) => {
    const box = strip.current;
    const card = box?.children[i] as HTMLElement | undefined;
    if (box && card) box.scrollTo({ left: card.offsetLeft - 16, behavior: 'smooth' });
  };
  // Keep the exercise being worked on in view.
  useEffect(() => {
    const i = session.exercises.findIndex((e) => e.exercise.id === currentExerciseId);
    if (i >= 0) goTo(i);
  }, [currentExerciseId]);

  const onScroll = () => {
    const box = strip.current;
    const first = box?.children[0] as HTMLElement | undefined;
    if (box && first) setPage(Math.round(box.scrollLeft / (first.offsetWidth + 12)));
  };

  return (
    <section aria-label="All exercises" className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-500">All sets</h3>
        <div className="flex gap-1">
          {session.exercises.map((ex, i) => (
            <button key={ex.exercise.id} type="button" aria-label={`Show ${ex.exercise.name}`} onClick={() => goTo(i)} className="py-2">
              <span
                className={cn(
                  'block h-1.5 rounded-full transition-all',
                  i === Math.min(page, count) ? 'w-5 bg-white' : ex.sets.every((s) => s.completed) ? 'w-1.5 bg-emerald-400' : 'w-1.5 bg-white/25',
                )}
              />
            </button>
          ))}
        </div>
      </div>

      <div
        ref={strip}
        onScroll={onScroll}
        className="scrollbar-none relative -mx-4 flex snap-x snap-mandatory scroll-px-4 items-start gap-3 overflow-x-auto px-4"
      >
        {session.exercises.map((ex) => (
          <ExerciseCard
            key={ex.exercise.id}
            ex={ex}
            current={ex.exercise.id === currentExerciseId}
            base={`/workouts/${session.id}`}
            send={send}
            workingId={workingId}
            timed={session.mode === 'auto'}
            onDone={onDone}
            onMove={onMove}
          />
        ))}
        <div className="w-[92%] shrink-0 snap-start rounded-[24px] border border-dashed border-white/15 p-5 text-center">
          <AddExercise session={session} traineeId={traineeId} send={send} />
        </div>
      </div>
    </section>
  );
}

function ExerciseCard({
  ex,
  current,
  base,
  send,
  workingId,
  timed,
  onDone,
  onMove,
}: {
  ex: SessionExercise;
  /** Without the timer any set can be ticked directly, and there is no rest to set. */
  timed: boolean;
  current: boolean;
  base: string;
  send: Send;
  workingId?: string;
  onDone: (setId: string) => void;
  onMove: (setId: string) => void;
}) {
  const { factor, unit } = unitFor(ex.exercise);
  const max = unit === 'sec' ? 300 : unit === 'min' ? 45 : 50;
  const step = unit === 'reps' ? 1 : 5;
  const name = ex.exercise.name;
  const done = ex.sets.filter((s) => s.completed).length;
  const column = 'w-14 shrink-0 text-center';
  const round = 'pressable ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-full';

  return (
    <article
      className={cn(
        'w-[92%] shrink-0 snap-start rounded-[24px] bg-zinc-950/90 p-3 ring-1',
        current ? 'ring-emerald-400/50' : 'ring-white/[0.08]',
      )}
    >
      <PickerHost>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h4 className="truncate font-display text-lg font-semibold text-zinc-100">{name}</h4>
            <p className="num text-xs text-zinc-500">
              {done} of {ex.sets.length} sets done
            </p>
          </div>
          {timed && (
          <div className="flex flex-col items-center">
            <CircularRepPicker
              aria-label={`Rest for ${name}`}
              unit="sec"
              value={ex.restSeconds}
              onChange={(v) => send(`${base}/exercises/${ex.exercise.id}/rest`, 'PATCH', { restSeconds: v })}
              min={0}
              max={600}
              step={5}
            />
            <span className="mt-0.5 text-[10px] uppercase tracking-wide text-zinc-500">Rest</span>
          </div>
          )}
        </div>
      </PickerHost>

      <div className="mt-2 flex items-center gap-1.5 px-1.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-600">
        <span className="w-4 shrink-0" />
        <span className={column}>Target</span>
        {ex.exercise.weighted && <span className={column}>Kg</span>}
        <span className={column}>Done</span>
      </div>

      <div className="mt-1 space-y-1.5">
        {ex.sets.map((s) => (
          <PickerHost key={s.id}>
            <div
              className={cn(
                'flex items-center gap-1.5 rounded-2xl p-1.5 ring-1',
                s.completed ? 'bg-emerald-950/40 ring-emerald-700/50' : s.id === workingId ? 'bg-emerald-500/10 ring-emerald-400/70' : 'bg-white/[0.03] ring-white/[0.04]',
              )}
            >
              <span className="num w-4 shrink-0 text-center text-xs font-semibold text-zinc-500">{s.setNumber}</span>
              <CircularRepPicker
                aria-label={`Target, ${name} set ${s.setNumber}`}
                unit={unit}
                value={Math.round(s.targetReps / factor)}
                onChange={(v) =>
                  send(`${base}/sets/${s.id}`, 'PATCH', {
                    targetReps: Math.round(v * factor),
                    // Until the set is done, "done" follows the target.
                    ...(s.completed ? {} : { actualReps: Math.round(v * factor) }),
                  })
                }
                min={step}
                max={max}
                step={step}
              />
              {ex.exercise.weighted && (
                <CircularRepPicker
                  aria-label={`Weight, ${name} set ${s.setNumber}`}
                  unit="kg"
                  value={s.actualWeightKg ?? s.targetWeightKg ?? 0}
                  onChange={(v) => send(`${base}/sets/${s.id}`, 'PATCH', { actualWeightKg: v })}
                  min={0}
                  max={300}
                  step={2.5}
                  decimals={1}
                />
              )}
              <CircularRepPicker
                aria-label={`Done, ${name} set ${s.setNumber}`}
                unit={unit}
                value={Math.round((s.actualReps ?? s.targetReps) / factor)}
                onChange={(v) => send(`${base}/sets/${s.id}`, 'PATCH', { actualReps: Math.round(v * factor) })}
                min={step}
                max={max}
                step={step}
              />
              {s.completed ? (
                <button
                  type="button"
                  aria-label={`Undo ${name} set ${s.setNumber}`}
                  onClick={() => send(`${base}/sets/${s.id}`, 'PATCH', { completed: false })}
                  className="ml-auto h-10 shrink-0 px-1 text-[11px] font-semibold text-emerald-400 underline"
                >
                  Undo
                </button>
              ) : s.id === workingId || !timed ? (
                <button type="button" aria-label={`Complete ${name} set ${s.setNumber}`} onClick={() => onDone(s.id)} className={cn(round, 'bg-emerald-400 text-black')}>
                  <Check className="h-5 w-5" />
                </button>
              ) : (
                <button type="button" aria-label={`Move to ${name} set ${s.setNumber}`} onClick={() => onMove(s.id)} className={cn(round, 'bg-white/[0.05] text-zinc-400 ring-1 ring-white/15')}>
                  <Play className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                aria-label={`Remove ${name} set ${s.setNumber}`}
                disabled={ex.sets.length <= 1}
                onClick={() => send(`${base}/sets/${s.id}`, 'DELETE')}
                className="grid h-10 w-7 shrink-0 place-items-center text-zinc-600 disabled:opacity-30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </PickerHost>
        ))}
      </div>

      <button
        type="button"
        onClick={() => send(`${base}/exercises/${ex.exercise.id}/sets`, 'POST')}
        className="mt-2 flex w-full items-center justify-center gap-1 rounded-2xl py-2 text-xs font-semibold text-zinc-400 ring-1 ring-white/10"
      >
        <Plus className="h-3.5 w-3.5" /> Add set
      </button>
    </article>
  );
}
