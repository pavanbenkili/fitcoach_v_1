'use client';

import { Check, Flag, Pause, Play, SkipForward } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CircularRepPicker, PickerHost } from '@/components/CircularRepPicker';
import { currentSet, LiveTimer } from '@/components/LiveSession';
import { Button, Notice, PageTitle, Spinner, Surface } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { localWeekday, unitFor, WEEKDAYS_SHORT } from '@/lib/format';
import type { Trainee } from '@/lib/types';

type Row = Trainee & { receivedAt: number };

export default function TrainerPage() {
  const { me } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  /** Goes up on every change, so a slower, older refresh cannot overwrite it. */
  const version = useRef(0);
  const isTrainer = !!me?.user.isTrainer;

  const load = useCallback(async () => {
    const seen = version.current;
    try {
      const list = await api<Trainee[]>('/trainer/trainees');
      if (seen === version.current) setRows(list.map((t) => ({ ...t, receivedAt: Date.now() })));
    } catch (e) {
      setErr((e as Error).message);
    }
  }, []);

  useEffect(() => {
    if (!isTrainer) return;
    void load();
    const id = window.setInterval(() => void load(), 2000);
    return () => window.clearInterval(id);
  }, [isTrainer, load]);

  if (!isTrainer) return <Notice>Trainer access required. Ask an admin to give it to you.</Notice>;

  async function link(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api('/trainer/trainees', { body: { code } });
      version.current++;
      setCode('');
      await load();
    } catch (x) {
      setErr((x as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <PageTitle title="Trainer" subtitle={`${rows?.length ?? 0} users training under you`} />
      <Surface>
        <form onSubmit={link} className="flex gap-2">
          <input
            aria-label="6-digit code from the user"
            placeholder="User's 6-digit code"
            inputMode="numeric"
            autoComplete="off"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="num min-w-0 flex-1 rounded-full bg-soft px-4 text-lg tracking-widest outline-none"
          />
          <Button type="submit" loading={busy} disabled={code.length !== 6}>
            Add user
          </Button>
        </form>
      </Surface>
      {err && <Notice>{err}</Notice>}
      {!rows ? (
        <Spinner />
      ) : !rows.length ? (
        <Notice tone="info">No users yet. Ask a user to open You → Trainer → Get 6-digit code.</Notice>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((t) => (
            <TraineeCard
              key={t.id}
              trainee={t}
              onChanged={(next) => {
                version.current++;
                setRows((all) =>
                  next
                    ? (all ?? []).map((r) => (r.id === t.id ? { ...next, receivedAt: Date.now() } : r))
                    : (all ?? []).filter((r) => r.id !== t.id),
                );
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TraineeCard({ trainee, onChanged }: { trainee: Row; onChanged: (next: Trainee | null) => void }) {
  const router = useRouter();
  const { startActing } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [asking, setAsking] = useState<'remove' | 'discard' | null>(null);
  const [dayId, setDayId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ setId: string; reps?: number; kg?: number }>({ setId: '' });

  const s = trainee.session;
  const hit = s ? currentSet(s) : null;
  const unit = hit ? unitFor(hit.ex.exercise) : null;
  const mine = draft.setId === hit?.set.id ? draft : { setId: hit?.set.id ?? '' };
  const reps = mine.reps ?? (hit && unit ? Math.round((hit.set.actualReps ?? hit.set.targetReps) / unit.factor) : 0);
  const kg = mine.kg ?? hit?.set.actualWeightKg ?? hit?.set.targetWeightKg ?? 0;
  const day = trainee.days.find((d) => d.id === dayId) ?? trainee.days.find((d) => d.weekday === localWeekday()) ?? trainee.days[0];

  async function run(work: () => Promise<Trainee | null>) {
    setBusy(true);
    setErr(null);
    setAsking(null);
    try {
      onChanged(await work());
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }
  const act = (action: string, extra: Record<string, unknown> = {}) =>
    void run(() => api<Trainee>(`/trainer/trainees/${trainee.id}/action`, { body: { action, ...extra } }));

  return (
    <Surface className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">{trainee.name}</h2>
          <p className="truncate text-xs text-muted">{trainee.email}</p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={!trainee.hasProfile}
          onClick={() => void startActing({ id: trainee.id, name: trainee.name }).then(() => router.push('/plan'))}
        >
          Plan & progress
        </Button>
      </div>

      {!s ? (
        !trainee.hasProfile ? (
          <p className="text-sm text-muted">This user has not finished their setup yet.</p>
        ) : !day ? (
          <p className="text-sm text-muted">No plan yet. Open “Plan & progress” to make one.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {trainee.days.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={d.id === day.id}
                  onClick={() => setDayId(d.id)}
                  className={cn('rounded-full px-3 py-1.5 text-xs font-semibold', d.id === day.id ? 'bg-primary text-on-primary' : 'bg-soft')}
                >
                  {WEEKDAYS_SHORT[d.weekday]} · {d.name}
                </button>
              ))}
            </div>
            <Button className="w-full" loading={busy} onClick={() => act('start', { planDayId: day.id })} icon={<Play className="h-4 w-4" />}>
              Start workout
            </Button>
          </>
        )
      ) : (
        <>
          <LiveTimer session={s} receivedAt={trainee.receivedAt} />
          {hit && unit && s.timer?.kind !== 'rest' && (
            <PickerHost>
              <div className="flex justify-center gap-6">
                <label className="flex flex-col items-center gap-1 text-xs text-muted">
                  Done {unit.unit}
                  <CircularRepPicker
                    aria-label={`${unit.label} done by ${trainee.name}`}
                    unit={unit.unit}
                    value={reps}
                    onChange={(v) => setDraft({ ...mine, reps: v })}
                    min={1}
                    max={unit.unit === 'sec' ? 300 : 50}
                    step={unit.unit === 'sec' ? 5 : 1}
                  />
                </label>
                {hit.ex.exercise.weighted && (
                  <label className="flex flex-col items-center gap-1 text-xs text-muted">
                    Weight
                    <CircularRepPicker
                      aria-label={`Weight for ${trainee.name}`}
                      unit="kg"
                      value={kg}
                      onChange={(v) => setDraft({ ...mine, kg: v })}
                      min={0}
                      max={300}
                      step={2.5}
                      decimals={1}
                    />
                  </label>
                )}
              </div>
            </PickerHost>
          )}
          <div className="grid grid-cols-2 gap-2">
            {s.timer?.kind === 'work' && hit ? (
              <Button
                loading={busy}
                icon={<Check className="h-4 w-4" />}
                onClick={() =>
                  act('doneSet', {
                    setId: hit.set.id,
                    actualReps: Math.max(1, Math.round(reps * unit!.factor)),
                    ...(hit.ex.exercise.weighted ? { actualWeightKg: kg } : {}),
                  })
                }
              >
                Done set
              </Button>
            ) : s.timer?.kind === 'rest' && s.timer.elapsed < s.timer.durationSec ? (
              <Button loading={busy} icon={<SkipForward className="h-4 w-4" />} onClick={() => act('skipRest')}>
                Skip rest
              </Button>
            ) : hit ? (
              <Button loading={busy} icon={<Play className="h-4 w-4" />} onClick={() => act('startSet', { setId: hit.set.id })}>
                Start set
              </Button>
            ) : (
              <Button loading={busy} icon={<Flag className="h-4 w-4" />} onClick={() => act('finish')}>
                Finish
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={!s.timer || busy}
              icon={s.timer?.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              onClick={() => act(s.timer?.paused ? 'resume' : 'pause')}
            >
              {s.timer?.paused ? 'Resume' : 'Pause'}
            </Button>
          </div>
          <div className="flex justify-between text-xs font-semibold">
            <button type="button" className="text-primary" disabled={busy || !s.totals.setsDone} onClick={() => act('finish')}>
              Finish workout
            </button>
            <button type="button" className="text-muted" onClick={() => setAsking('discard')}>
              Cancel workout
            </button>
          </div>
        </>
      )}

      {asking ? (
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          {asking === 'remove' ? 'Remove this user?' : 'Delete this workout?'}
          <Button
            size="sm"
            onClick={() =>
              asking === 'discard'
                ? act('discard')
                : void run(async () => {
                    await api(`/trainer/trainees/${trainee.id}`, { method: 'DELETE' });
                    return null;
                  })
            }
          >
            Yes
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setAsking(null)}>
            No
          </Button>
        </div>
      ) : (
        <button type="button" className="text-xs text-muted underline" onClick={() => setAsking('remove')}>
          Remove user
        </button>
      )}
      {err && <Notice>{err}</Notice>}
    </Surface>
  );
}
