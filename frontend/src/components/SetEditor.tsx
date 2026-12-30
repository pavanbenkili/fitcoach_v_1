'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import type { Exercise, Session } from '@/lib/types';

export type Send = (path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown) => void;

export function AddExercise({ session, traineeId, send }: { session: Session; traineeId: string; send: Send }) {
  const [list, setList] = useState<Exercise[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const base = `/workouts/${session.id}`;
  const used = new Set(session.exercises.map((e) => e.exercise.id));

  return (
    <div>
      {list ? (
        <select
          aria-label="Add exercise"
          className="w-full rounded-full bg-soft px-3 py-2 text-sm text-ink"
          value=""
          onChange={(e) => {
            if (e.target.value) send(`${base}/exercises/${e.target.value}`, 'POST');
            setList(null);
          }}
        >
          <option value="">Choose an exercise…</option>
          {list
            .filter((e) => !used.has(e.id))
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
        </select>
      ) : (
        <button
          type="button"
          className="text-xs font-semibold text-primary"
          onClick={() => void api<Exercise[]>('/exercises', { as: traineeId }).then(setList).catch((e) => setErr(e.message))}
        >
          + Add exercise to this workout
        </button>
      )}
      {err && <p className="text-xs text-danger">{err}</p>}
    </div>
  );
}
