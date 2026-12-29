'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { clock, unitFor } from '@/lib/format';
import type { Session, SessionExercise, SetEntry } from '@/lib/types';

export const allSets = (s: Session) => s.exercises.flatMap((ex) => ex.sets.map((set) => ({ ex, set })));

/** The next set after the one done last, so jumping to another exercise stays there. */
export function nextSet(s: Session) {
  const sets = allSets(s);
  let last = -1;
  let when = 0;
  sets.forEach((x, i) => {
    const t = x.set.completedAt ? new Date(x.set.completedAt).getTime() : 0;
    if (t > when) [last, when] = [i, t];
  });
  return [...sets.slice(last + 1), ...sets.slice(0, last + 1)].find((x) => !x.set.completed) ?? null;
}

/** The set the timer is on; after a rest has started, the one coming next. */
export function currentSet(s: Session): { ex: SessionExercise; set: SetEntry } | null {
  const sets = allSets(s);
  const timed = s.timer?.kind === 'work' ? sets.find((x) => x.set.id === s.timer!.setId) : undefined;
  return timed ?? nextSet(s);
}

/** `receivedAt` is when the session arrived, so the clock runs smoothly between refreshes. */
export function LiveTimer({ session, receivedAt }: { session: Session; receivedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const t = session.timer;
  const elapsed = t ? t.elapsed + (t.paused ? 0 : Math.max(0, now - receivedAt) / 1000) : 0;
  const left = t ? Math.max(0, Math.ceil(t.durationSec - elapsed)) : 0;
  const total = Math.max(0, (now - new Date(session.startedAt).getTime()) / 1000);
  const state = !t ? (session.mode === 'auto' ? 'READY' : 'WORKOUT TIME') : t.paused ? 'PAUSED' : t.kind === 'work' ? (left ? 'WORKING' : 'TIME’S UP') : left ? 'RESTING' : 'REST OVER';
  const hit = currentSet(session);
  const rest = t?.kind === 'rest';

  return (
    <div className="space-y-2">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className={cn('text-xs font-bold tracking-wide', !t || t.paused ? 'text-muted' : rest ? 'text-sky-500' : 'text-emerald-500')}>
            {state}
          </p>
          <p className="num text-4xl font-bold tabular-nums">{clock(t ? left : total)}</p>
        </div>
        <p className="num text-right text-xs text-muted">
          Workout {clock(total)}
          <br />
          {session.totals.setsDone}/{session.totals.setsTotal} sets
        </p>
      </div>
      <div className="well-3d h-2.5 overflow-hidden rounded-full">
        <div
          className={cn('h-full rounded-full transition-[width] duration-500', rest ? 'bg-sky-400' : 'bg-emerald-400')}
          style={{ width: `${t ? Math.min(100, (elapsed / t.durationSec) * 100) : 0}%` }}
        />
      </div>
      {hit ? (
        <p className="text-sm">
          <span className="font-semibold">
            {rest ? 'Next: ' : ''}
            {hit.ex.exercise.name}
          </span>{' '}
          <span className="text-muted">
            · set {hit.set.setNumber} of {hit.ex.sets.length} · {Math.round(hit.set.targetReps / unitFor(hit.ex.exercise).factor)}{' '}
            {unitFor(hit.ex.exercise).unit}
          </span>
        </p>
      ) : (
        <p className="text-sm font-semibold">All sets done</p>
      )}
    </div>
  );
}
