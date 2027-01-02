import { unitFor } from './format';
import type { Exercise, Session, SetEntry } from './types';

export type Period = { start: Date; end: Date; previous: Date; label: string; previousLabel: string };
export function monthPeriod(offset: number, now = new Date()): Period {
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  const previous = new Date(start.getFullYear(), start.getMonth() - 1, 1);
  const label = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
  return { start, end, previous, label: label(start), previousLabel: label(previous) };
}

export type Visit = { id: string; at: string; sets: SetEntry[]; avgWeight: number | null; avgResult: number | null; volume: number };
export type ExerciseReport = { exercise: Exercise; visits: Visit[] };
const average = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const numbers = (values: (number | null)[]) => values.filter((v): v is number => v != null && Number.isFinite(v));

/** Only completed sets with recorded values contribute to averages or volume. */
export function exerciseReports(sessions: Session[]): ExerciseReport[] {
  const reports = new Map<string, ExerciseReport>();
  for (const session of [...sessions].sort((a, b) => Date.parse(a.completedAt ?? a.startedAt) - Date.parse(b.completedAt ?? b.startedAt))) {
    if (session.status !== 'completed') continue;
    for (const ex of session.exercises) {
      const sets = ex.sets.filter(s => s.completed).sort((a, b) => a.setNumber - b.setNumber);
      if (!sets.length) continue;
      const { factor } = unitFor(ex.exercise);
      const row = reports.get(ex.exercise.id) ?? { exercise: ex.exercise, visits: [] };
      row.visits.push({
        id: session.id,
        at: session.completedAt ?? session.startedAt,
        sets,
        avgWeight: ex.exercise.weighted ? average(numbers(sets.map(s => s.actualWeightKg))) : null,
        avgResult: average(numbers(sets.map(s => s.actualReps)).map(n => n / factor)),
        volume: ex.exercise.metric === 'reps' && ex.exercise.weighted ? sets.reduce((sum, s) => sum + (s.actualWeightKg ?? 0) * (s.actualReps ?? 0), 0) : 0,
      });
      reports.set(ex.exercise.id, row);
    }
  }
  return [...reports.values()].sort((a, b) => a.exercise.name.localeCompare(b.exercise.name));
}
export function reportTotals(report: ExerciseReport, visits: Visit[]) {
  const sets = visits.flatMap(v => v.sets);
  const { factor } = unitFor(report.exercise);
  return {
    visits: visits.length,
    sets: sets.length,
    avgWeight: report.exercise.weighted ? average(numbers(sets.map(s => s.actualWeightKg))) : null,
    avgResult: average(numbers(sets.map(s => s.actualReps)).map(n => n / factor)),
    volume: visits.reduce((sum, v) => sum + v.volume, 0),
  };
}
export function monthVisits(report: ExerciseReport, period: Period) {
  const current = report.visits.filter(v => Date.parse(v.at) >= +period.start && Date.parse(v.at) < +period.end);
  const previous = report.visits.filter(v => Date.parse(v.at) >= +period.previous && Date.parse(v.at) < +period.start);
  return { current, previous, now: reportTotals(report, current), before: reportTotals(report, previous) };
}
