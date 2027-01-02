'use client';

import { ArrowRight, Check, Clock, Dumbbell, Moon, Play } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ForgeArt } from '@/components/ForgeArt';
import { ContentFade } from '@/components/PageFade';
import { DashboardSkeleton } from '@/components/Skeleton';
import { StartWorkoutSheet } from '@/components/StartWorkoutSheet';
import { Button, EmptyState, Notice, ProgressBar, Stat, Surface } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatKg, greeting, localWeekday, prescription, tzOffset, WEEKDAYS_LONG } from '@/lib/format';
import { useFetch } from '@/lib/hooks';
import type { PlanDay, ProgressSummary, TodayInfo } from '@/lib/types';

export default function DashboardPage() {
  const { me, acting } = useAuth();
  const locked = !!me?.trainingNow && !acting;
  const router = useRouter();
  const today = useFetch<TodayInfo>(`/plans/today?weekday=${localWeekday()}`);
  const progress = useFetch<ProgressSummary>(`/progress/summary?tz=${tzOffset()}`);
  const [startDay, setStartDay] = useState<PlanDay | null>(null);
  const [error, setError] = useState<string | null>(null);

  const firstName = me?.user.name.split(' ')[0] ?? '';
  const t = today.data;
  const p = progress.data;
  const booting = (today.loading && !t) || (progress.loading && !p && !today.error);

  if (booting) return <DashboardSkeleton />;

  return (
    <ContentFade className="space-y-3 sm:space-y-5">
      <header className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold sm:text-3xl">
            {t?.activeSession ? 'Keep it going.' : 'Ready to train?'}
          </h1>
          <p className="text-xs text-muted sm:text-sm">
            Hi, {firstName}
          </p>
        </div>
      </header>

      {error && <Notice>{error}</Notice>}
      {today.error && <Notice>{today.error}</Notice>}

      {t && !t.hasPlan && (
        <EmptyState
          title="Set up your plan"
          body="Generate a famous-style starter split, or design every day yourself."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/plan" className="btn-3d-primary pressable inline-flex h-10 items-center rounded-full px-5 text-sm font-semibold text-on-primary">
                Open plan
              </Link>
              {!locked && <Link href="/plan?design=1" className="btn-3d-secondary pressable inline-flex h-10 items-center rounded-full px-5 text-sm font-semibold">
                Design myself
              </Link>}
            </div>
          }
        />
      )}

      {t?.hasPlan && <section className="rounded-[24px] border border-line bg-primary-soft p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">{t.activeSession?'In progress':t.today?'Today / '+t.today.focus:'Recovery'}</p>
            <h2 className="mt-1 text-2xl font-bold sm:text-3xl">{t.activeSession?.name??t.today?.name??'Rest day'}</h2>
            <p className="mt-1 text-sm text-muted">{t.today?`${t.today.exercises.length} exercises · ${t.today.estMinutes} min`:t.next?`Next: ${WEEKDAYS_LONG[t.next.weekday]}`:'Take time to recover.'}</p>
          </div>
          <ForgeArt className="w-[112px] shrink-0 sm:w-40"/>
        </div>
        {t.activeSession?<Link href={`/workout?id=${t.activeSession.id}`} className="btn-3d-primary mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl font-bold text-on-primary"><Play className="h-4 w-4"/>Continue workout</Link>:!locked&&(t.today||t.next)?<Button className="mt-4 w-full !rounded-xl" onClick={()=>setStartDay(t.today??t.next!)} icon={<Play className="h-4 w-4"/>}>{t.today?'Review & start':'Train anyway'}</Button>:null}
      </section>}

      <StartWorkoutSheet
        day={startDay}
        open={!!startDay}
        onClose={() => setStartDay(null)}
        onStarted={(s) => router.push(`/workout?id=${s.id}`)}
      />

      {p && (
        <>
          <Surface>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold sm:text-lg">This week</h2>
              <Link className="text-sm font-bold text-primary" href="/plan">View plan</Link>
            </div>
            <ProgressBar className="mt-2" value={p.thisWeek.target ? (p.thisWeek.done / p.thisWeek.target) * 100 : 0} />
            <ul className="mt-3 grid grid-cols-7 gap-1">
              {p.thisWeek.days.map((d) => (
                <li key={d.date} className="flex flex-col items-center gap-1">
                  <span className={cn('text-[10px]', d.isToday ? 'font-semibold text-ink' : 'text-muted')}>{d.label}</span>
                  <span
                    className={cn(
                      'grid h-8 w-8 place-items-center rounded-full ring-1 transition-transform duration-300 ease-spring sm:h-9 sm:w-9',
                      d.done ? 'btn-3d-primary text-on-primary ring-primary/40' : d.planned ? 'tile-3d ring-line/40' : 'well-3d ring-transparent',
                      d.isToday && !d.done && 'scale-110 ring-2 ring-primary',
                    )}
                  >
                    {d.done ? <Check className="h-4 w-4" aria-label="Done" /> : d.planned ? <Dumbbell className="h-3.5 w-3.5 text-muted" aria-label="Planned" /> : <span className="h-1 w-1 rounded-full bg-line" aria-label="Rest" />}
                  </span>
                </li>
              ))}
            </ul>
          </Surface>

          <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
            <Stat label="Workouts this week" value={`${p.thisWeek.done} / ${p.thisWeek.target}`} />
            <Stat label="Weekly streak" value={`${p.weekStreak} ${p.weekStreak===1?'week':'weeks'}`} />
            <Stat label="Lifted" value={p.totals.volume ? formatKg(p.totals.volume) : '0 kg'} />
            <Stat label="Avg rest" value={p.totals.avgRestSeconds ? `${p.totals.avgRestSeconds}s` : '-'} />
          </div>

          {t?.next && <Surface><h2 className="text-base font-semibold">Up next</h2><Link href="/plan" className="mt-2 flex items-center gap-3"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><Dumbbell className="h-6 w-6"/></span><div className="min-w-0 flex-1"><p className="font-bold">{t.next.name}</p><p className="text-sm text-muted">{WEEKDAYS_LONG[t.next.weekday]} · {t.next.focus}</p></div><ArrowRight className="h-5 w-5 text-muted"/></Link></Surface>}
          {t?.today && <Surface><h2 className="font-bold">Today's exercises</h2><ul className="mt-2 divide-y divide-line">{t.today.exercises.map(pe=><li key={pe.id} className="flex justify-between gap-2 py-2 text-sm"><span>{pe.exercise.name}</span><span className="text-muted">{prescription(pe,pe.exercise)}</span></li>)}</ul></Surface>}
          {p.insights[0] && (
            <Surface>
              <p className="text-sm text-muted">{p.insights[0].text}</p>
            </Surface>
          )}
        </>
      )}
    </ContentFade>
  );
}
