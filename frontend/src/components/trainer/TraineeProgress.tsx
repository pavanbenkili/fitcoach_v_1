'use client';

import { ChevronDown, Info, TrendingUp, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { MonthlyReport } from '@/components/MonthlyReport';
import { ProgressChartsPanel } from '@/components/ProgressChartsPanel';
import { Notice, Spinner, Stat, Surface } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatDate, formatKg, tzOffset, unitFor } from '@/lib/format';
import { useFetch } from '@/lib/hooks';
import type { HistoryItem, ProgressSummary, Session } from '@/lib/types';

const loading = (
  <div className="grid place-items-center py-8">
    <Spinner />
  </div>
);

/** The user's whole progress and every finished workout. */
export function TraineeProgress({ traineeId }: { traineeId: string }) {
  const progress = useFetch<ProgressSummary>(`/progress/summary?tz=${tzOffset()}`, traineeId);
  const history = useFetch<HistoryItem[]>('/workouts?limit=100', traineeId);
  const [openId, setOpenId] = useState<string | null>(null);

  const p = progress.data;
  if (progress.error) return <Notice>{progress.error}</Notice>;
  if (!p) return loading;
  if (p.totals.workouts === 0) return <Notice tone="info">No finished workouts yet.</Notice>;

  return (
    <div className="space-y-4">
      {history.data&&<MonthlyReport history={history.data} as={traineeId}/>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Workouts" value={p.totals.workouts} />
        <Stat label="Week streak" value={p.weekStreak} />
        <Stat label="Total lifted" value={formatKg(p.totals.volume)} />
        <Stat label="This week" value={`${p.thisWeek.done}/${p.thisWeek.target}`} />
      </div>

      <ProgressChartsPanel charts={p.charts} fallbackWeekly={p.weekly} repsTrend={p.repsTrend} />

      {p.insights.length > 0 && (
        <Surface>
          <h3 className="mb-3 text-lg font-semibold">Notes</h3>
          <ul className="space-y-2 text-sm">
            {p.insights.map((i, n) => {
              const Icon = i.type === 'good' ? TrendingUp : i.type === 'warn' ? TriangleAlert : Info;
              return (
                <li key={n} className="flex items-start gap-2">
                  <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', i.type === 'warn' ? 'text-danger' : 'text-primary')} aria-hidden />
                  <span>{i.text}</span>
                </li>
              );
            })}
          </ul>
        </Surface>
      )}

      {p.records.length > 0 && (
        <Surface>
          <h3 className="mb-1 text-lg font-semibold">Personal bests</h3>
          <ul className="divide-y divide-line/60">
            {p.records.map((r) => (
              <li key={r.exerciseId} className="flex items-baseline justify-between gap-3 py-2.5">
                <span className="min-w-0 truncate text-sm font-medium">{r.name}</span>
                <span className="num shrink-0 text-sm text-muted">
                  {r.weight} kg x {r.reps}
                </span>
              </li>
            ))}
          </ul>
        </Surface>
      )}

      <Surface>
        <h3 className="mb-1 text-lg font-semibold">All workouts</h3>
        {history.error && <Notice>{history.error}</Notice>}
        {!history.data ? (
          history.loading && loading
        ) : (
          <ul className="divide-y divide-line/60">
            {history.data.map((h) => {
              const open = openId === h.id;
              return (
                <li key={h.id}>
                  <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : h.id)} className="flex w-full items-center gap-3 py-3 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{h.name}</span>
                      <span className="block text-xs text-muted">{formatDate(h.completedAt)}</span>
                    </span>
                    <span className="num shrink-0 text-right text-xs text-muted">
                      {h.setsDone}/{h.setsTotal} sets{h.durationMin ? ` · ${h.durationMin} min` : ''}
                    </span>
                    <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
                  </button>
                  {open && <WorkoutDetail id={h.id} traineeId={traineeId} />}
                </li>
              );
            })}
          </ul>
        )}
      </Surface>
    </div>
  );
}

function WorkoutDetail({ id, traineeId }: { id: string; traineeId: string }) {
  const { data, error } = useFetch<Session>(`/workouts/${id}`, traineeId);
  if (error) return <Notice>{error}</Notice>;
  if (!data) return loading;
  return (
    <ul className="mb-3 space-y-2 rounded-2xl bg-soft/60 p-3">
      {data.exercises.map((e) => {
        const { factor, unit } = unitFor(e.exercise);
        const done = e.sets.filter((s) => s.completed);
        return (
          <li key={e.exercise.id} className="text-sm">
            <p className="font-medium">{e.exercise.name}</p>
            <p className="num text-xs text-muted">
              {done.length
                ? done
                    .map((s) => `${Math.round((s.actualReps ?? s.targetReps) / factor)} ${unit}${e.exercise.weighted && s.actualWeightKg != null ? ` × ${s.actualWeightKg} kg` : ''}`)
                    .join(', ')
                : 'Skipped'}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
