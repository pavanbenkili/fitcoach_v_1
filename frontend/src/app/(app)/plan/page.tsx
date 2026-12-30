'use client';

import { useAuth } from '@/lib/auth';
import { Check, Clock, MoreVertical, PenLine, Play, Plus, RefreshCw, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CustomPlanBuilder } from '@/components/CustomPlanBuilder';
import { ExerciseHowToSheet, HowToButton } from '@/components/ExerciseHowToSheet';
import { StartWorkoutSheet } from '@/components/StartWorkoutSheet';
import { ContentFade } from '@/components/PageFade';
import { PlanSkeleton } from '@/components/Skeleton';
import { Button, EmptyState, Notice, PageTitle, Surface } from '@/components/ui';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { capitalize, localWeekday, prescription, WEEKDAYS_LONG, WEEKDAYS_SHORT } from '@/lib/format';
import { useFetch } from '@/lib/hooks';
import type { Exercise, Plan, PlanDay } from '@/lib/types';

type MenuItem = {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  disabled?: boolean;
};

/** Compact ⋮ menu — keeps plan UI free of button clutter. */
function DotsMenu({ items, align = 'right', label = 'More actions' }: { items: MenuItem[]; align?: 'left' | 'right'; label?: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-soft hover:text-ink"
      >
        <MoreVertical className="h-5 w-5" aria-hidden />
      </button>
      {open && (
        <ul
          id={menuId}
          role="menu"
          className={cn(
            'absolute z-30 mt-1 min-w-[11.5rem] overflow-hidden rounded-2xl glass py-1',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {items.map((item) => (
            <li key={item.label} role="none">
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-medium transition hover:bg-soft disabled:pointer-events-none disabled:opacity-40"
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
              >
                {item.icon}
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Clear day table — scrolls sideways on small screens so every column stays readable. */
function DayTable({ day, onHowTo }: { day: PlanDay; onHowTo: (ex: Exercise) => void }) {
  return (
    <div className="-mx-1 overflow-x-auto overscroll-x-contain px-1 [-webkit-overflow-scrolling:touch]">
      <table className="w-full min-w-[30rem] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line/70 text-[10px] font-semibold uppercase tracking-wide text-muted sm:text-[11px]">
            <th className="sticky left-0 bg-surface px-2 py-2 font-semibold sm:static sm:bg-transparent sm:px-3">#</th>
            <th className="sticky left-7 bg-surface px-2 py-2 font-semibold sm:static sm:left-auto sm:bg-transparent sm:px-3">
              Exercise
            </th>
            <th className="px-2 py-2 font-semibold sm:px-3">Muscle</th>
            <th className="px-2 py-2 font-semibold sm:px-3">Sets</th>
            <th className="px-2 py-2 font-semibold sm:px-3">Reps</th>
            <th className="px-2 py-2 font-semibold sm:px-3">Rest</th>
            <th className="px-2 py-2 font-semibold sm:px-3">Rx</th>
          </tr>
        </thead>
        <tbody>
          {day.exercises.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-3 py-6 text-center text-muted">
                No exercises on this day yet.
              </td>
            </tr>
          ) : (
            day.exercises.map((pe, i) => (
              <tr key={pe.id} className="border-b border-line/50 last:border-0">
                <td className="num sticky left-0 bg-surface px-2 py-2.5 text-muted sm:static sm:bg-transparent sm:px-3">
                  {i + 1}
                </td>
                <td className="sticky left-7 max-w-[12rem] bg-surface px-2 py-2.5 sm:static sm:max-w-none sm:bg-transparent sm:px-3">
                  <button
                    type="button"
                    onClick={() => onHowTo(pe.exercise)}
                    className="block max-w-full truncate text-left font-medium text-ink hover:text-primary hover:underline"
                  >
                    {pe.exercise.name}
                  </button>
                  <HowToButton className="mt-1" onClick={() => onHowTo(pe.exercise)} />
                </td>
                <td className="whitespace-nowrap px-2 py-2.5 capitalize text-muted sm:px-3">
                  {capitalize(pe.exercise.muscle)}
                </td>
                <td className="num px-2 py-2.5 sm:px-3">{pe.sets}</td>
                <td className="num px-2 py-2.5 sm:px-3">{pe.targetReps ?? pe.repMax}</td>
                <td className="num px-2 py-2.5 sm:px-3">{pe.restSeconds}s</td>
                <td className="num whitespace-nowrap px-2 py-2.5 text-muted sm:px-3">
                  {prescription(pe, pe.exercise)}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function PlanPage() {
  const router = useRouter();
  const { me, acting } = useAuth();
  const locked = !!me?.trainingNow && !acting;
  const { data: plan, loading, error, setData } = useFetch<Plan | null>('/plans/active');
  const [customOpen, setCustomOpen] = useState(false);
  const [editWeekday, setEditWeekday] = useState<number | null>(null);
  const [startDay, setStartDay] = useState<PlanDay | null>(null);
  const [fromOnboarding, setFromOnboarding] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [busyGen, setBusyGen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pickMode, setPickMode] = useState<'edit' | 'add' | null>(null);
  const [mounted, setMounted] = useState(false);
  const [howto, setHowto] = useState<Exercise | null>(null);
  const todayIdx = localWeekday();

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const q = new URLSearchParams(window.location.search);
    if (q.get('design') === '1') {
      setFromOnboarding(true);
      setPickMode(plan?.days?.length ? 'edit' : 'add');
    }
    if (q.get('review') === '1') {
      setReviewMode(true);
      setFromOnboarding(true);
    }
  }, [plan?.days?.length]);

  async function regenerate() {
    setBusyGen(true);
    setErr(null);
    try {
      const next = await api<Plan>('/plans/generate', { method: 'POST' });
      setData(next);
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusyGen(false);
  }

  function acceptPlan() {
    setReviewMode(false);
    setFromOnboarding(false);
    router.replace('/dashboard');
  }

  function openEditDay(weekday: number) {
    setEditWeekday(weekday);
    setCustomOpen(true);
    setPickMode(null);
  }

  if (loading && !plan) return <PlanSkeleton />;

  const todayDay = plan?.days.find((d) => d.weekday === todayIdx) ?? null;
  const reviewDay = todayDay ?? plan?.days[0] ?? null;
  const usedWeekdays = new Set(plan?.days.map((d) => d.weekday) ?? []);

  const planMenuItems: MenuItem[] = [
    {
      label: 'Edit day',
      icon: <PenLine className="h-4 w-4 text-muted" aria-hidden />,
      onClick: () => setPickMode('edit'),
      disabled: !usedWeekdays.size,
    },
    ...(usedWeekdays.size < 7
      ? [
          {
            label: 'Add day',
            icon: <Plus className="h-4 w-4 text-muted" aria-hidden />,
            onClick: () => setPickMode('add'),
          },
        ]
      : []),
  ];

  return (
    <ContentFade>
      <PageTitle
        title="Your plan"
        subtitle={plan?.name ?? 'Edit one training day at a time'}
        action={plan && !locked ? <DotsMenu items={planMenuItems} label="Plan actions" /> : undefined}
      />
      {(error || err) && (
        <div className="mb-4">
          <Notice>{error ?? err}</Notice>
        </div>
      )}

      {reviewMode && plan && !locked && (
        <Surface className="mb-4 bg-primary-soft ring-1 ring-primary/30">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Starter plan ready</p>
              <h2 className="mt-1 font-display text-xl font-semibold">{plan.name}</h2>
              <p className="mt-1 text-sm text-muted">
                Review the week below. To change something, edit one day at a time, then accept.
              </p>
            </div>
            <DotsMenu
              label="Starter plan actions"
              items={[
                {
                  label: 'Edit a day',
                  icon: <PenLine className="h-4 w-4 text-muted" aria-hidden />,
                  onClick: () => setPickMode('edit'),
                },
                {
                  label: busyGen ? 'Generating…' : 'New starter',
                  icon: <RefreshCw className={cn('h-4 w-4 text-muted', busyGen && 'animate-spin')} aria-hidden />,
                  onClick: () => {
                    if (!busyGen) void regenerate();
                  },
                  disabled: busyGen,
                },
              ]}
            />
          </div>
          {reviewDay && (
            <div className="mt-4 rounded-2xl bg-bg/70 p-3 ring-1 ring-line/40">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">
                {todayDay ? 'Today’s split' : `${WEEKDAYS_LONG[reviewDay.weekday]} split`}
              </p>
              <p className="mt-0.5 font-semibold">{reviewDay.name}</p>
              <div className="mt-2">
                <DayTable day={reviewDay} onHowTo={setHowto} />
              </div>
            </div>
          )}
          <div className="mt-4">
            <Button onClick={acceptPlan} icon={<Check className="h-4 w-4" aria-hidden />}>
              Accept this plan
            </Button>
          </div>
        </Surface>
      )}

      {!plan && locked ? (
        <EmptyState title="No plan yet" body="You can make one after your trainer ends this workout." />
      ) : !plan ? (
        <EmptyState
          title="No plan yet"
          body="Generate a starter split, or build day by day yourself."
          action={
            <div className="inline-flex items-center gap-1">
              <Button
                loading={busyGen}
                onClick={async () => {
                  setBusyGen(true);
                  setErr(null);
                  try {
                    const next = await api<Plan>('/plans/generate', { method: 'POST' });
                    setData(next);
                    setReviewMode(true);
                  } catch (e) {
                    setErr((e as Error).message);
                  }
                  setBusyGen(false);
                }}
                icon={<RefreshCw className="h-4 w-4" />}
              >
                Generate starter plan
              </Button>
              <DotsMenu
                align="left"
                label="More plan options"
                items={[
                  {
                    label: 'Add first day',
                    icon: <Plus className="h-4 w-4 text-muted" aria-hidden />,
                    onClick: () => setPickMode('add'),
                  },
                ]}
              />
            </div>
          }
        />
      ) : (
        <ul className="space-y-3 sm:space-y-4">
          {plan.days.map((d) => (
            <li key={d.id}>
              <Surface className="overflow-hidden p-0">
                <div className="flex items-start gap-3 px-3 py-3 sm:px-4 sm:py-4">
                  <div
                    className={cn(
                      'grid h-11 w-11 shrink-0 place-items-center rounded-xl text-xs font-semibold sm:h-12 sm:w-12 sm:text-sm',
                      d.weekday === todayIdx ? 'btn-3d-primary text-on-primary' : 'tile-3d',
                    )}
                  >
                    {WEEKDAYS_SHORT[d.weekday]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-base font-semibold sm:text-lg">{d.name}</h2>
                    <p className="mt-0.5 text-xs text-muted sm:text-sm">{d.focus}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-muted sm:text-xs">
                      <span>{d.exercises.length} exercises</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" aria-hidden />
                        ~{d.estMinutes} min
                      </span>
                    </p>
                  </div>
                  {!locked && <DotsMenu
                    label={`${d.name} actions`}
                    items={[
                      {
                        label: 'Start workout',
                        icon: <Play className="h-4 w-4 text-muted" aria-hidden />,
                        onClick: () => setStartDay(d),
                      },
                      {
                        label: 'Edit day',
                        icon: <PenLine className="h-4 w-4 text-muted" aria-hidden />,
                        onClick: () => openEditDay(d.weekday),
                      },
                    ]}
                  />}
                </div>

                <div className="border-t border-line/50 px-2 py-2 sm:px-3 sm:py-3">
                  <DayTable day={d} onHowTo={setHowto} />
                </div>
              </Surface>
            </li>
          ))}
        </ul>
      )}

      {mounted &&
        !locked &&
        pickMode &&
        createPortal(
          <div
            className="fixed inset-0 z-[180] flex flex-col justify-end bg-black/45 backdrop-blur-[3px] sm:items-center sm:justify-center"
            role="dialog"
            aria-modal="true"
          >
            <button
              type="button"
              className="absolute inset-0 cursor-default"
              aria-label="Close"
              onClick={() => setPickMode(null)}
            />
            <div className="relative w-full surface-3d rounded-t-[28px] p-4 shadow-elev-3 sm:max-w-md sm:rounded-[28px] sm:p-5">
              <div className="mb-1 flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold">
                  {pickMode === 'edit' ? 'Edit which day?' : 'Add which day?'}
                </h2>
                <button
                  type="button"
                  onClick={() => setPickMode(null)}
                  className="grid h-9 w-9 place-items-center rounded-full bg-soft"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mb-4 text-sm text-muted">One day at a time — keeps editing simple on any screen.</p>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {WEEKDAYS_LONG.map((label, weekday) => {
                  const used = usedWeekdays.has(weekday);
                  if (pickMode === 'edit' && !used) return null;
                  if (pickMode === 'add' && used) return null;
                  return (
                    <li key={weekday}>
                      <button
                        type="button"
                        onClick={() => openEditDay(weekday)}
                        className={cn(
                          'flex w-full flex-col items-start rounded-2xl px-3 py-3 text-left ring-1 transition',
                          'bg-soft ring-line/50 hover:bg-primary-soft hover:ring-primary',
                          weekday === todayIdx && 'ring-primary/40',
                        )}
                      >
                        <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                          {WEEKDAYS_SHORT[weekday]}
                        </span>
                        <span className="font-semibold">{label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {pickMode === 'edit' && !usedWeekdays.size && (
                <p className="mt-3 text-center text-sm text-muted">No days yet — add one first.</p>
              )}
              {pickMode === 'add' && usedWeekdays.size >= 7 && (
                <p className="mt-3 text-center text-sm text-muted">All weekdays are already in your plan.</p>
              )}
            </div>
          </div>,
          document.body,
        )}

      <ExerciseHowToSheet exercise={howto} open={!!howto} onClose={() => setHowto(null)} />

      <StartWorkoutSheet
        day={startDay}
        open={!!startDay}
        onClose={() => setStartDay(null)}
        onStarted={(s) => router.push(`/workout?id=${s.id}`)}
      />

      <CustomPlanBuilder
        open={customOpen}
        existing={plan}
        focusWeekday={editWeekday}
        onClose={() => {
          setCustomOpen(false);
          setEditWeekday(null);
          if (fromOnboarding && !reviewMode) {
            setFromOnboarding(false);
            router.replace('/plan');
          }
        }}
        onCreated={(p) => {
          setData(p);
          setStartDay(null);
          setErr(null);
          setEditWeekday(null);
          setCustomOpen(false);
          if (reviewMode) {
            router.replace('/plan?review=1');
            return;
          }
          if (fromOnboarding) {
            setFromOnboarding(false);
            router.replace('/plan');
          }
        }}
      />
    </ContentFade>
  );
}
