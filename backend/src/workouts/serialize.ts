import { SetLog, WorkoutSession } from '../db/entities';
import { serializeExercise } from '../exercises/serialize';

/** Total kg lifted (reps x weight) over completed, weighted sets. */
export function sessionTotals(sets: SetLog[]) {
  let setsDone = 0;
  let volume = 0;
  for (const s of sets) {
    if (!s.completed) continue;
    setsDone++;
    if (s.exercise?.metric === 'reps' && s.actualWeightKg && s.actualReps) {
      volume += s.actualWeightKg * s.actualReps;
    }
  }
  return { setsDone, setsTotal: sets.length, volume: Math.round(volume) };
}

export function durationSeconds(s: WorkoutSession): number | null {
  if (!s.completedAt) return null;
  return Math.max(0, Math.round((s.completedAt.getTime() - s.startedAt.getTime()) / 1000));
}

export function durationMinutes(s: WorkoutSession): number | null {
  const sec = durationSeconds(s);
  if (sec == null) return null;
  return Math.max(1, Math.round(sec / 60));
}

export interface StoredTimer {
  kind: 'work' | 'rest';
  setId: string;
  durationSec: number;
  /** Seconds already run when saved. */
  elapsed: number;
  paused: boolean;
  /** Server clock (ms) when saved. */
  at: number;
}

export function readTimer(s: WorkoutSession): StoredTimer | null {
  if (!s.timer || s.status !== 'in_progress') return null;
  const t: StoredTimer = JSON.parse(s.timer);
  // Elapsed time is worked out on the server, so wrong phone clocks do not matter.
  const elapsed = t.paused ? t.elapsed : t.elapsed + (Date.now() - t.at) / 1000;
  return { ...t, elapsed: Math.max(0, elapsed) };
}

export function serializeSession(s: WorkoutSession) {
  const sets = [...s.sets].sort((a, b) => a.exerciseOrder - b.exerciseOrder || a.setNumber - b.setNumber);
  const groups = new Map<number, any>();
  for (const set of sets) {
    let g = groups.get(set.exerciseOrder);
    if (!g) {
      g = { exercise: serializeExercise(set.exercise), restSeconds: set.restTarget, sets: [] };
      groups.set(set.exerciseOrder, g);
    }
    g.sets.push({
      id: set.id,
      setNumber: set.setNumber,
      repMin: set.repMin,
      repMax: set.repMax,
      targetReps: set.targetReps ?? set.repMax,
      targetWeightKg: set.targetWeightKg,
      actualReps: set.actualReps,
      actualWeightKg: set.actualWeightKg,
      completed: set.completed,
      completedAt: set.completedAt,
      restSeconds: set.restSeconds,
    });
  }
  // A set timer left on a set that is already done (or removed) would block the controls.
  let timer = readTimer(s);
  if (timer?.kind === 'work' && !sets.some((x) => x.id === timer!.setId && !x.completed)) timer = null;
  return {
    id: s.id,
    name: s.name,
    status: s.status,
    mode: (s.mode === 'auto' ? 'auto' : 'normal') as 'auto' | 'normal',
    planDayId: s.planDayId,
    startedAt: s.startedAt,
    completedAt: s.completedAt,
    durationMin: durationMinutes(s),
    durationSec: durationSeconds(s),
    notes: s.notes,
    timer,
    trainerRun: !!s.trainerRun,
    exercises: [...groups.values()],
    totals: sessionTotals(sets),
  };
}
