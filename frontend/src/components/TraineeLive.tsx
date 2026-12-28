'use client';

import { ArrowLeft, Check, Eye } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { unitFor } from '@/lib/format';
import type { Session } from '@/lib/types';
import { LiveTimer } from './LiveSession';
import { Notice, Spinner, Surface } from './ui';

/** What a user sees while a trainer runs their workout: everything, with nothing to change. */
export function TraineeLive({ id, trainer }: { id: string; trainer: string }) {
  const [data, setData] = useState<{ session: Session; at: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let timeout = 0;
    const load = async () => {
      try {
        const session = await api<Session>(`/workouts/${id}`);
        if (alive) {
          setData({ session, at: Date.now() });
          setError(null);
        }
      } catch (e) {
        const status = (e as { status?: number }).status;
        if (alive) {
          if (status === 404) setData(null);
          setError(status === 404 ? 'This workout was cancelled.' : (e as Error).message);
        }
      }
      if (alive) timeout = window.setTimeout(load, 2000);
    };
    void load();
    return () => {
      alive = false;
      window.clearTimeout(timeout);
    };
  }, [id]);

  const session = data?.session;
  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-4">
      <Link href="/dashboard" className="inline-flex items-center gap-2 font-semibold">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Home
      </Link>
      <Notice tone="info">
        <Eye className="mr-1 inline h-4 w-4" aria-hidden /> {trainer} is controlling this workout. You can view only.
      </Notice>
      {error && <Notice>{error}</Notice>}
      {!session && !error && <Spinner />}
      {session && (
        <>
          <h1 className="text-2xl font-bold">{session.name}</h1>
          <Surface>
            {session.status === 'completed' ? (
              <p className="text-lg font-semibold">
                Workout done · {session.totals.setsDone}/{session.totals.setsTotal} sets
              </p>
            ) : (
              <LiveTimer session={session} receivedAt={data!.at} />
            )}
          </Surface>
          {session.exercises.map((ex) => {
            const { factor, unit } = unitFor(ex.exercise);
            return (
              <Surface key={ex.exercise.id}>
                <p className="font-semibold">{ex.exercise.name}</p>
                <ul className="mt-1 divide-y divide-line/40 text-sm">
                  {ex.sets.map((s) => (
                    <li key={s.id} className="flex justify-between py-1.5">
                      <span className="text-muted">Set {s.setNumber}</span>
                      <span className="num">
                        {Math.round((s.completed ? (s.actualReps ?? 0) : s.targetReps) / factor)} {unit}
                        {ex.exercise.weighted && s.actualWeightKg != null ? ` × ${s.actualWeightKg} kg` : ''}
                        {s.completed && <Check className="ml-2 inline h-4 w-4 text-emerald-500" aria-label="Done" />}
                      </span>
                    </li>
                  ))}
                </ul>
              </Surface>
            );
          })}
        </>
      )}
    </main>
  );
}
