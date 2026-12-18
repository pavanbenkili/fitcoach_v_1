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
    exercises: [...groups.values()],
    totals: sessionTotals(sets),
  };
}
