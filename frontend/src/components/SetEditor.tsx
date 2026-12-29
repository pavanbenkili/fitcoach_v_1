'use client';

import { Check, Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { unitFor } from '@/lib/format';
import type { Exercise, Session, SessionExercise } from '@/lib/types';
import { CircularRepPicker, PickerHost } from './CircularRepPicker';

export type Send = (path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown) => void;

/** Every set of a running workout, editable by the trainer. Each change is saved as it is made. */
export function SetEditor({
  session,
  traineeId,
  send,
  workingId,
  onDone,
  onMove,
}: {
  session: Session;
  traineeId: string;
  send: Send;
  /** The only set that can be ticked. */
  workingId?: string;
  onDone: (setId: string) => void;
  onMove: (setId: string) => void;
}) {
  const [list, setList] = useState<Exercise[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const base = `/workouts/${session.id}`;
  const used = new Set(session.exercises.map((e) => e.exercise.id));

  return (
    <div className="space-y-3">
      {session.exercises.map((ex) => (
        <ExerciseEditor key={ex.exercise.id} ex={ex} base={base} send={send} workingId={workingId} onDone={onDone} onMove={onMove} />
      ))}
      {list ? (
        <select
          aria-label="Add exercise"
          className="w-full rounded-full bg-soft px-3 py-2 text-sm"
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

function ExerciseEditor({
  ex,
  base,
  send,
  workingId,
  onDone,
  onMove,
}: {
  ex: SessionExercise;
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

  return (
    <div className="rounded-2xl bg-soft/50 p-2">
      <p className="text-sm font-semibold">{name}</p>
      <PickerHost>
        <div className="mt-1 flex items-center gap-2 text-xs text-muted">
          Rest
          <CircularRepPicker
            aria-label={`Rest for ${name}`}
            unit="sec"
            value={ex.restSeconds}
            onChange={(v) => send(`${base}/exercises/${ex.exercise.id}/rest`, 'PATCH', { restSeconds: v })}
            min={0}
            max={600}
            step={5}
          />
        </div>
      </PickerHost>
      {ex.sets.map((s) => (
        <PickerHost key={s.id}>
          <div className="flex items-end gap-2 border-t border-line/40 py-2 text-[11px] text-muted">
            <span className="mb-3 w-4 font-semibold">{s.setNumber}</span>
            <label className="flex flex-col items-center">
              Target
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
            </label>
            {ex.exercise.weighted && (
              <label className="flex flex-col items-center">
                Kg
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
              </label>
            )}
            <label className="flex flex-col items-center">
              Done
              <CircularRepPicker
                aria-label={`Done, ${name} set ${s.setNumber}`}
                unit={unit}
                value={Math.round((s.actualReps ?? s.targetReps) / factor)}
                onChange={(v) => send(`${base}/sets/${s.id}`, 'PATCH', { actualReps: Math.round(v * factor) })}
                min={step}
                max={max}
                step={step}
              />
            </label>
            {s.completed ? (
              <button
                type="button"
                aria-label={`Undo ${name} set ${s.setNumber}`}
                onClick={() => send(`${base}/sets/${s.id}`, 'PATCH', { completed: false })}
                className="mb-3 ml-auto text-[11px] font-semibold text-emerald-600 underline"
              >
                Done · Undo
              </button>
            ) : s.id === workingId ? (
              <button
                type="button"
                aria-label={`Complete ${name} set ${s.setNumber}`}
                onClick={() => onDone(s.id)}
                className="mb-1 ml-auto grid h-9 w-9 place-items-center rounded-full bg-emerald-500 text-black"
              >
                <Check className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                aria-label={`Move to ${name} set ${s.setNumber}`}
                onClick={() => onMove(s.id)}
                className="mb-1 ml-auto grid h-9 w-9 place-items-center rounded-full bg-soft"
              >
                <Play className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              aria-label={`Remove ${name} set ${s.setNumber}`}
              disabled={ex.sets.length <= 1}
              onClick={() => send(`${base}/sets/${s.id}`, 'DELETE')}
              className="mb-1 grid h-9 w-9 place-items-center rounded-full bg-soft disabled:opacity-30"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </PickerHost>
      ))}
      <button type="button" className="flex items-center gap-1 text-xs font-semibold text-primary" onClick={() => send(`${base}/exercises/${ex.exercise.id}/sets`, 'POST')}>
        <Plus className="h-3.5 w-3.5" /> Add set
      </button>
    </div>
  );
}
