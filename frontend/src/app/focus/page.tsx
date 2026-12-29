'use client';

import { Check, ChevronDown, Flag, MoreHorizontal, Pause, Play, SkipForward, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ExercisePager } from '@/components/focus/ExercisePager';
import { LiveStage, livePhase, useNowTick } from '@/components/focus/LiveStage';
import { PHASE_RGB } from '@/components/PhaseRing';
import { TimerChoice } from '@/components/TimerChoice';
import { Button, FullPageSpinner, Notice, Sheet, Spinner } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { localWeekday, WEEKDAYS_LONG } from '@/lib/format';
import { initials, personColor } from '@/lib/people';
import { SHOWN_KEY, statusOf, useTrainees, useTraineeControls, type Row } from '@/lib/trainer';
import type { Session, Trainee, WorkoutMode } from '@/lib/types';

const iconButton = 'pressable grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/[0.06] text-zinc-300 ring-1 ring-white/10';

/** One user at a time, full screen, in the same look as the workout player. */
export default function FocusPage() {
  const router = useRouter();
  const { me, acting, stopActing } = useAuth();
  const isTrainer = !!me?.user.isTrainer;
  const { rows, err, load, touch, change } = useTrainees(isTrainer);
  const [shown, setShown] = useState<string | null>(null);

  useEffect(() => setShown(sessionStorage.getItem(SHOWN_KEY)), []);
  // Coming here while editing a user's plan ends the editing.
  useEffect(() => {
    if (acting) void stopActing();
  }, [acting, stopActing]);
  useEffect(() => {
    document.documentElement.style.backgroundColor = '#000';
    document.body.style.backgroundColor = '#000';
    return () => {
      document.documentElement.style.backgroundColor = '';
      document.body.style.backgroundColor = '';
    };
  }, []);

  const exit = () => router.push('/trainer');

  if (acting) return <FullPageSpinner />;
  if (!isTrainer || !rows?.length) {
    if (isTrainer && !rows && !err) return <FullPageSpinner />;
    return (
      <main className="mx-auto max-w-md space-y-3 px-4 py-6">
        <Notice tone={err || !isTrainer ? 'error' : 'info'}>
          {!isTrainer ? 'Trainer access required.' : (err ?? 'No users yet. Add one on the Trainer page.')}
        </Notice>
        <Button className="w-full" variant="secondary" onClick={exit}>
          Back to Trainer
        </Button>
      </main>
    );
  }

  const index = Math.max(0, rows.findIndex((r) => r.id === shown));
  const trainee = rows[index];

  return (
    // A new key per user, so nothing from one user carries over to the next.
    <FocusScreen
      key={trainee.id}
      rows={rows}
      index={index}
      loadError={err}
      onShow={(id) => {
        setShown(id);
        sessionStorage.setItem(SHOWN_KEY, id);
        window.scrollTo({ top: 0 });
      }}
      onExit={exit}
      onChanged={(next) => change(trainee.id, next)}
      onSending={touch}
      onStale={() => void load()}
    />
  );
}

function FocusScreen({
  rows,
  index,
  loadError,
  onShow,
  onExit,
  onChanged,
  onSending,
  onStale,
}: {
  rows: Row[];
  index: number;
  loadError: string | null;
  onShow: (id: string) => void;
  onExit: () => void;
  onChanged: (next: Trainee | null) => void;
  onSending: () => void;
  onStale: () => void;
}) {
  const trainee = rows[index];
  const color = personColor(index);
  const { s, hit, busy, err, asking, setAsking, dayId, setDayId, send, act } = useTraineeControls({
    trainee,
    onChanged,
    onSending,
    onStale,
  });
  const [sheet, setSheet] = useState<'users' | 'more' | null>(null);
  const [mode, setMode] = useState<WorkoutMode>('auto');
  // Once the workout is finished or cancelled, go back to the user's page.
  const had = useRef(!!s);
  useEffect(() => {
    if (had.current && !s) onExit();
    had.current = !!s;
  }, [s, onExit]);
  const day = trainee.days.find((d) => d.id === dayId) ?? trainee.days.find((d) => d.weekday === localWeekday()) ?? trainee.days[0];
  const running = !!s && !!s.trainerRun;
  const error = err ?? loadError;
  const closeSheet = () => {
    setSheet(null);
    setAsking(null);
  };

  return (
    // Always dark here, like the workout player, keeping the chosen colour palette.
    <div data-theme="dark" data-palette={document.documentElement.dataset.palette} className="min-h-dvh overflow-x-hidden bg-black text-zinc-300">
      {/* Slim bar: who, and the way out. The rest of the screen is for the workout. */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-black/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-md items-center gap-2 px-4 py-2">
          <button type="button" aria-label="Back to Trainer" onClick={onExit} className={iconButton}>
            <X className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label={`Change user, now ${trainee.name}`}
            aria-haspopup="dialog"
            onClick={() => setSheet('users')}
            className="pressable mx-auto flex h-10 min-w-0 items-center gap-2 rounded-full bg-white/[0.06] pl-1 pr-3 ring-1 ring-white/10"
          >
            <Avatar name={trainee.name} color={color} className="h-8 w-8 text-xs" />
            <span className="truncate text-sm font-semibold text-white">{trainee.name}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden />
          </button>
          {running ? (
            <button type="button" aria-label="Finish or cancel workout" onClick={() => setSheet('more')} className={iconButton}>
              <MoreHorizontal className="h-4 w-4" aria-hidden />
            </button>
          ) : (
            <span className="w-10 shrink-0" />
          )}
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-6 px-4 pb-[calc(8rem+env(safe-area-inset-bottom))] pt-4">
        {error && <Notice>{error}</Notice>}

        {s ? (
          <>
            {!running && (
              <p className="rounded-2xl bg-amber-400/10 px-4 py-2.5 text-center text-sm text-amber-300 ring-1 ring-amber-400/30">
                Training on their own. Take control to make changes.
              </p>
            )}
            <LiveStage session={s} receivedAt={trainee.receivedAt} hit={hit} send={running ? send : undefined} />
            {running && (
              <ExercisePager
                session={s}
                traineeId={trainee.id}
                send={send}
                workingId={hit?.set.id}
                currentExerciseId={hit?.ex.exercise.id}
                onDone={(setId) => act('doneSet', { setId })}
                onMove={(setId) => act('startSet', { setId })}
              />
            )}
          </>
        ) : (
          <section className="space-y-4">
            <div className="pt-6 text-center">
              <Avatar name={trainee.name} color={color} className="mx-auto h-20 w-20 text-2xl" />
              <h1 className="mt-4 text-2xl font-semibold text-white">Not training yet</h1>
              <p className="mt-1 text-sm text-zinc-500">
                {!trainee.hasProfile
                  ? `${trainee.name} has not finished their setup.`
                  : !day
                    ? 'No plan yet. Exit and open “Plan & progress” to make one.'
                    : 'Choose a workout to start.'}
              </p>
            </div>
            {trainee.hasProfile && (
              <div className="space-y-2">
                {trainee.days.map((d) => {
                  const picked = d.id === day?.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      aria-pressed={picked}
                      onClick={() => setDayId(d.id)}
                      className={cn(
                        'pressable flex w-full items-center gap-3 rounded-[22px] p-4 text-left ring-1',
                        picked ? 'bg-emerald-500/10 ring-emerald-400/70' : 'bg-white/[0.04] ring-white/10',
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display text-lg font-semibold text-white">{d.name}</span>
                        <span className="block text-xs text-zinc-500">
                          {WEEKDAYS_LONG[d.weekday]}
                          {d.weekday === localWeekday() ? ' · Today' : ''}
                        </span>
                      </span>
                      <span className={cn('grid h-7 w-7 place-items-center rounded-full ring-1', picked ? 'bg-emerald-400 text-black ring-emerald-400' : 'ring-white/20')}>
                        {picked && <Check className="h-4 w-4" aria-hidden />}
                      </span>
                    </button>
                  );
                })}
                <TimerChoice mode={mode} onChange={setMode} />
              </div>
            )}
          </section>
        )}
      </main>

      {/* One main action, always under the thumb. */}
      <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.06] bg-black/85 backdrop-blur-xl">
        <div className="mx-auto max-w-md px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
          {s ? (
            running ? (
              <RunningActions session={s} receivedAt={trainee.receivedAt} hit={hit} busy={busy} act={act} />
            ) : (
              <MainButton busy={busy} onClick={() => act('take')}>
                Take control
              </MainButton>
            )
          ) : trainee.hasProfile && day ? (
            <MainButton busy={busy} onClick={() => act('start', { planDayId: day.id, mode })}>
              <Play className="h-5 w-5" aria-hidden /> Start workout
            </MainButton>
          ) : (
            <Button className="w-full" variant="secondary" onClick={onExit}>
              Back to Trainer
            </Button>
          )}
        </div>
      </footer>

      <Sheet open={sheet === 'users'} onClose={closeSheet} title="Your users">
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li key={r.id}>
              <button
                type="button"
                aria-current={r.id === trainee.id || undefined}
                onClick={() => {
                  closeSheet();
                  onShow(r.id);
                }}
                className={cn('pressable flex w-full items-center gap-3 rounded-2xl p-2.5 text-left', r.id === trainee.id ? 'bg-primary-soft' : 'bg-soft/60')}
              >
                <Avatar name={r.name} color={personColor(i)} className="h-10 w-10 text-sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.name}</span>
                  <span className="block text-xs text-muted">{statusOf(r.session)}</span>
                </span>
                {r.id === trainee.id && <Check className="h-4 w-4 text-primary" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      <Sheet open={sheet === 'more' && running} onClose={closeSheet} title={asking === 'discard' ? 'Delete this workout?' : 'Workout'}>
        {asking === 'discard' ? (
          <div className="flex gap-3">
            <Button variant="secondary" className="flex-1" onClick={() => setAsking(null)}>
              Go back
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={() => {
                closeSheet();
                act('discard');
              }}
            >
              Delete
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              disabled={busy || !s?.totals.setsDone}
              onClick={() => {
                closeSheet();
                act('finish');
              }}
            >
              Finish workout
            </Button>
            <Button variant="ghost" onClick={() => setAsking('discard')}>
              Cancel workout
            </Button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function Avatar({ name, color, className }: { name: string; color: string; className: string }) {
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-full font-bold text-white', className)} style={{ backgroundColor: color }} aria-hidden>
      {initials(name)}
    </span>
  );
}

function MainButton({ busy, onClick, tint = PHASE_RGB.work.a, children }: { busy: boolean; onClick: () => void; tint?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className="btn-tint pressable inline-flex h-14 w-full items-center justify-center gap-2 rounded-full text-lg font-semibold text-black disabled:opacity-60"
      style={{ '--tint': tint } as CSSProperties}
    >
      {busy ? <Spinner className="h-5 w-5 text-black" /> : children}
    </button>
  );
}

function RunningActions({
  session,
  receivedAt,
  hit,
  busy,
  act,
}: {
  session: Session;
  receivedAt: number;
  hit: ReturnType<typeof useTraineeControls>['hit'];
  busy: boolean;
  act: (action: string, extra?: Record<string, unknown>) => void;
}) {
  const now = useNowTick();
  const { phase, left } = livePhase(session, receivedAt, now, !!hit);
  const paused = !!session.timer?.paused;

  const main =
    phase === 'work' && hit
      ? { label: 'Done set', icon: Check, run: () => act('doneSet', { setId: hit.set.id }) }
      : phase === 'rest' && left > 0
        ? { label: 'Skip rest', icon: SkipForward, run: () => act('skipRest') }
        : hit && session.mode !== 'auto'
          ? { label: 'Done set', icon: Check, run: () => act('doneSet', { setId: hit.set.id }) }
          : hit
          ? { label: 'Start set', icon: Play, run: () => act('startSet', { setId: hit.set.id }) }
          : { label: 'Finish workout', icon: Flag, run: () => act('finish') };
  const Icon = main.icon;

  return (
    <div className="flex gap-2">
      <MainButton busy={busy} onClick={main.run} tint={phase === 'rest' ? PHASE_RGB.rest.a : PHASE_RGB.work.a}>
        <Icon className="h-5 w-5" aria-hidden /> {main.label}
      </MainButton>
      {session.timer && (
        <button
          type="button"
          aria-label={paused ? 'Resume timer' : 'Pause timer'}
          disabled={busy}
          onClick={() => act(paused ? 'resume' : 'pause')}
          className="pressable grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/[0.08] text-white ring-1 ring-white/15 disabled:opacity-50"
        >
          {paused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
        </button>
      )}
    </div>
  );
}
