'use client';

import { ChevronRight, Play } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { currentSet, LiveTimer } from '@/components/LiveSession';
import { TimerChoice } from '@/components/TimerChoice';
import { Button, Notice, Surface } from '@/components/ui';
import { cn } from '@/lib/cn';
import { localWeekday, WEEKDAYS_SHORT } from '@/lib/format';
import { useTraineeControls, type Row } from '@/lib/trainer';
import type { Trainee, WorkoutMode } from '@/lib/types';

/** Start a workout, or jump into the one that is running. The controls live on the live screen. */
export function TraineeWorkout({
  trainee,
  onChanged,
  onSending,
  onStale,
  onPlan,
}: {
  trainee: Row;
  onChanged: (next: Trainee | null) => void;
  onSending: () => void;
  onStale: () => void;
  onPlan: () => void;
}) {
  const router = useRouter();
  const { s, busy, err, dayId, setDayId, act } = useTraineeControls({ trainee, onChanged, onSending, onStale });
  const day = trainee.days.find((d) => d.id === dayId) ?? trainee.days.find((d) => d.weekday === localWeekday()) ?? trainee.days[0];
  const running = !!s?.trainerRun;
  const [mode, setMode] = useState<WorkoutMode>('auto');

  // Starting or taking over a workout opens the live screen.
  const was = useRef(running);
  useEffect(() => {
    if (running && !was.current) router.push('/focus');
    was.current = running;
  }, [running, router]);

  return (
    <div className="space-y-3">
      {err && <Notice>{err}</Notice>}
      {s ? (
        <Surface className="space-y-3">
          <p className="truncate font-display text-lg font-semibold">{s.name}</p>
          <LiveTimer session={s} receivedAt={trainee.receivedAt} />
          {running ? (
            <Button size="lg" className="w-full" onClick={() => router.push('/focus')}>
              Open live workout <ChevronRight className="h-5 w-5" aria-hidden />
            </Button>
          ) : (
            <>
              <p className="text-sm text-muted">{currentSet(s) ? 'Training on their own.' : 'All sets done.'}</p>
              <Button size="lg" className="w-full" loading={busy} onClick={() => act('take')}>
                Take control
              </Button>
            </>
          )}
        </Surface>
      ) : !trainee.hasProfile ? (
        <Notice tone="info">{trainee.name} has not finished their setup yet.</Notice>
      ) : !day ? (
        <Surface className="space-y-3 text-center">
          <p className="text-muted">No workouts planned yet.</p>
          <Button onClick={onPlan}>Set the schedule</Button>
        </Surface>
      ) : (
        <Surface className="space-y-3">
          <h3 className="text-sm font-semibold text-muted">Choose a workout</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {trainee.days.map((d) => (
              <button
                key={d.id}
                type="button"
                aria-pressed={d.id === day.id}
                onClick={() => setDayId(d.id)}
                className={cn('pressable min-w-0 rounded-2xl px-3 py-3 text-left', d.id === day.id ? 'btn-3d-primary text-on-primary' : 'bg-soft')}
              >
                <span className="block text-[11px] font-semibold uppercase opacity-70">
                  {WEEKDAYS_SHORT[d.weekday]}
                  {d.weekday === localWeekday() ? ' · Today' : ''}
                </span>
                <span className="block truncate text-sm font-semibold">{d.name}</span>
              </button>
            ))}
          </div>
          <TimerChoice mode={mode} onChange={setMode} />
          <Button size="lg" className="w-full" loading={busy} onClick={() => act('start', { planDayId: day.id, mode })} icon={<Play className="h-5 w-5" />}>
            Start workout
          </Button>
        </Surface>
      )}
    </div>
  );
}
