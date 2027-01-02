'use client';

import { Info, TriangleAlert, TrendingUp } from 'lucide-react';
import Link from 'next/link';
import { MonthlyReport } from '@/components/MonthlyReport';
import { ContentFade } from '@/components/PageFade';
import { ProgressChartsPanel } from '@/components/ProgressChartsPanel';
import { ProgressSkeleton, Skeleton, SkeletonLine } from '@/components/Skeleton';
import { EmptyState, Notice, PageTitle, Stat, Surface } from '@/components/ui';
import { formatDate, formatKg, tzOffset } from '@/lib/format';
import { useFetch } from '@/lib/hooks';
import type { HistoryItem, ProgressSummary } from '@/lib/types';

export default function ProgressPage() {
  const progress = useFetch<ProgressSummary>(`/progress/summary?tz=${tzOffset()}`);
  const history = useFetch<HistoryItem[]>('/workouts?limit=100');

  const p = progress.data;
  if (progress.loading && !p) return <ProgressSkeleton />;
  if (progress.error) return <Notice>{progress.error}</Notice>;
  if (!p) return null;

  if (p.totals.workouts === 0) {
    return (
      <ContentFade>
        <PageTitle title="Progress" />
        <EmptyState
          title="Nothing to chart yet"
          body="Finish your first workout and your volume, rest times and records will show up here."
          action={
            <Link
              href="/dashboard"
              className="inline-flex h-11 items-center btn-3d-primary pressable rounded-full px-5 font-semibold text-on-primary"
            >
              Go to today
            </Link>
          }
        />
      </ContentFade>
    );
  }

  return (
    <ContentFade className="space-y-6">
      <PageTitle title="Progress" subtitle="Your training, in numbers." />
      {history.data && <MonthlyReport history={history.data}/> }

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Workouts" value={p.totals.workouts} />
        <Stat label="Week streak" value={p.weekStreak} />
        <Stat label="Total lifted" value={formatKg(p.totals.volume)} />
        <Stat
          label="Average rest"
          value={p.totals.avgRestSeconds ? `${p.totals.avgRestSeconds}s` : '-'}
          hint={p.totals.avgSessionMin ? `${p.totals.avgSessionMin} min per workout` : undefined}
        />
      </div>

      <ProgressChartsPanel charts={p.charts} fallbackWeekly={p.weekly} repsTrend={p.repsTrend} />

      {p.insights.length > 0 && (
        <Surface>
          <h2 className="mb-3 text-xl font-semibold">What we noticed</h2>
          <ul className="space-y-3">
            {p.insights.map((i, idx) => {
              const Icon = i.type === 'good' ? TrendingUp : i.type === 'warn' ? TriangleAlert : Info;
              return (
                <li key={idx} className="flex items-start gap-3">
                  <Icon
                    className={
                      i.type === 'warn'
                        ? 'mt-0.5 h-5 w-5 shrink-0 text-danger'
                        : 'mt-0.5 h-5 w-5 shrink-0 text-primary'
                    }
                    aria-hidden
                  />
                  <span>{i.text}</span>
                </li>
              );
            })}
          </ul>
        </Surface>
      )}

      {p.records.length > 0 && (
        <Surface>
          <h2 className="mb-1 text-xl font-semibold">Personal bests</h2>
          <p className="mb-3 text-sm text-muted">Estimated one-rep max from your best set.</p>
          <ul className="divide-y divide-line/60">
            {p.records.map((r) => (
              <li key={r.exerciseId} className="flex items-baseline justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.name}</p>
                  <p className="num text-sm text-muted">
                    {r.weight} kg x {r.reps} · {formatDate(r.date)}
                  </p>
                </div>
                <span className="num shrink-0 font-display text-xl font-semibold">{Math.round(r.e1rm)} kg</span>
              </li>
            ))}
          </ul>
        </Surface>
      )}

      <Surface>
        <h2 className="mb-3 text-xl font-semibold">Recent workouts</h2>
        {history.loading && !history.data ? (
          <div className="space-y-3 py-1">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <SkeletonLine className="w-36" />
                  <SkeletonLine className="w-24" />
                </div>
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        ) : (
          <ul className="divide-y divide-line/60">
            {(history.data ?? []).slice(0,10).map((h) => (
              <li key={h.id}>
                <Link
                  href={`/workout?id=${h.id}`}
                  className="flex items-baseline justify-between gap-4 py-3 hover:opacity-80"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{h.name}</p>
                    <p className="text-sm text-muted">{formatDate(h.completedAt)}</p>
                  </div>
                  <p className="num shrink-0 text-right text-sm text-muted">
                    {h.setsDone}/{h.setsTotal} sets{h.durationMin ? ` · ${h.durationMin} min` : ''}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Surface>
    </ContentFade>
  );
}
