'use client';

import { Check, Flag, Pause, Play, SkipForward } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CircularRepPicker, PickerHost } from '@/components/CircularRepPicker';
import { currentSet, LiveTimer } from '@/components/LiveSession';
import { SetEditor, type Send } from '@/components/SetEditor';
import { Button, Notice, PageTitle, Spinner, Surface } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { localWeekday, unitFor, WEEKDAYS_SHORT } from '@/lib/format';
import { useLive } from '@/lib/live';
import { initials, personColor } from '@/lib/people';
import type { Session, Trainee } from '@/lib/types';

type Row = Trainee & { receivedAt: number };

export default function TrainerPage() {
  const { me, acting } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  /** Goes up on every change, so a slower, older refresh cannot overwrite it. */
  const version = useRef(0);
  const isTrainer = !!me?.user.isTrainer;
  const [shown, setShown] = useState('all');
  useEffect(() => setShown(sessionStorage.getItem('fitcoach_shown') ?? 'all'), []);
  const show = (id: string) => {
    setShown(id);
    sessionStorage.setItem('fitcoach_shown', id);
  };
  const selected = rows?.some((r) => r.id === shown) ? shown : 'all';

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
  }, [isTrainer, load]);
  // Reload only when the server says something changed.
  useLive(() => void load(), isTrainer);

  // While editing a user, `me` is that user; wait for the trainer's own account to come back.
  if (!isTrainer) return acting ? <Spinner /> : <Notice>Trainer access required. Ask an admin to give it to you.</Notice>;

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
        <>
        <div className="sticky top-14 z-20 flex gap-2 overflow-x-auto bg-bg/90 py-2 backdrop-blur">
          <button
            type="button"
            aria-pressed={selected === 'all'}
            aria-label="Show All users"
            onClick={() => show('all')}
            className={cn('shrink-0 rounded-2xl px-4 text-sm font-semibold shadow-elev-1', selected === 'all' ? 'bg-primary text-on-primary' : 'bg-soft')}
          >
            All
          </button>
          {rows.map((r, i) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={selected === r.id}
              aria-label={`Show ${r.name}`}
              onClick={() => show(r.id)}
              className={cn('flex shrink-0 items-center gap-2 rounded-2xl border-2 py-1.5 pl-1.5 pr-3 text-left shadow-elev-1', selected !== r.id && 'bg-soft')}
              style={{ borderColor: personColor(i), ...(selected === r.id ? { backgroundColor: personColor(i), color: '#fff' } : {}) }}
            >
              <span
                className="grid h-9 w-9 place-items-center rounded-full text-sm font-bold text-white ring-2 ring-white/70"
                style={{ backgroundColor: personColor(i) }}
                aria-hidden
              >
                {initials(r.name)}
              </span>
              <span>
                <span className="block text-sm font-bold leading-tight">{r.name}</span>
                <span className="block text-[11px] leading-tight opacity-80">{statusOf(r.session)}</span>
              </span>
            </button>
          ))}
        </div>
        <div className={cn('grid gap-4', selected === 'all' && 'md:grid-cols-2')}>
          {rows.map((t, i) => (
            <div key={t.id} hidden={selected !== 'all' && selected !== t.id}>
            <TraineeCard
              trainee={t}
              color={personColor(i)}
              onChanged={(next) => {
                version.current++;
                setRows((all) =>
                  next
                    ? (all ?? []).map((r) => (r.id === t.id ? { ...next, receivedAt: Date.now() } : r))
                    : (all ?? []).filter((r) => r.id !== t.id),
                );
              }}
              onSending={() => version.current++}
              onStale={() => void load()}
            />
            </div>
          ))}
        </div>
        </>
      )}
    </div>
  );
}

function statusOf(s: Session | null) {
  if (!s) return 'Not training';
  if (!s.trainerRun) return 'Training alone';
  if (s.timer?.paused) return 'Paused';
  return s.timer?.kind === 'rest' ? 'Resting' : s.timer ? 'Working' : 'Ready';
}

function TraineeCard({
  color,
  trainee,
  onChanged,
  onSending,
  onStale,
}: {
  color: string;
  trainee: Row;
  onChanged: (next: Trainee | null) => void;
  onSending: () => void;
  onStale: () => void;
}) {
  const router = useRouter();
  const { startActing } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [asking, setAsking] = useState<'remove' | 'discard' | null>(null);
  const [dayId, setDayId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  /** Saves for one user go one after another, so two quick edits cannot overwrite each other. */
  const queue = useRef(Promise.resolve());
  const waiting = useRef(0);

  const s = trainee.session;
  const hit = s ? currentSet(s) : null;
  const unit = hit ? unitFor(hit.ex.exercise) : null;
  const reps = hit && unit ? Math.round((hit.set.actualReps ?? hit.set.targetReps) / unit.factor) : 0;
  const kg = hit?.set.actualWeightKg ?? hit?.set.targetWeightKg ?? 0;

  const send: Send = (path, method, body) => {
    setErr(null);
    onSending();
    waiting.current++;
    queue.current = queue.current.then(async () => {
      try {
        const session = await api<Session>(path, { method, body, as: trainee.id });
        // Show the result of the last save only, so earlier replies do not undo newer picks.
        if (waiting.current === 1) onChanged({ ...trainee, session });
      } catch (e) {
        setErr((e as Error).message);
        onStale();
      }
      waiting.current--;
    });
  };
  const setPath = hit ? `/workouts/${s!.id}/sets/${hit.set.id}` : '';
  const day = trainee.days.find((d) => d.id === dayId) ?? trainee.days.find((d) => d.weekday === localWeekday()) ?? trainee.days[0];

  async function run(work: () => Promise<Trainee | null>) {
    setBusy(true);
    setErr(null);
    setAsking(null);
    try {
      await queue.current; // edits first, then the button
      onChanged(await work());
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }
  const act = (action: string, extra: Record<string, unknown> = {}) =>
    void run(() => api<Trainee>(`/trainer/trainees/${trainee.id}/action`, { body: { action, ...extra } }));

  return (
    <Surface className="space-y-3 overflow-hidden !pt-0" style={{ border: `3px solid ${color}` }}>
      {/* Coloured name bar: always clear whose controls these are. */}
      <div className="-mx-3.5 flex items-center gap-3 px-3.5 py-3 text-white sm:-mx-5 sm:px-5" style={{ backgroundColor: color }}>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-base font-bold" style={{ color }} aria-hidden>
          {initials(trainee.name)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-xl font-bold leading-tight">{trainee.name}</h2>
          <p className="truncate text-xs opacity-85">{statusOf(s)} · {trainee.email}</p>
        </div>
        <button
          type="button"
          disabled={!trainee.hasProfile}
          onClick={() => void startActing({ id: trainee.id, name: trainee.name }).then(() => router.push('/plan'))}
          className="shrink-0 rounded-full bg-white/20 px-3 py-1.5 text-xs font-semibold ring-1 ring-white/50 disabled:opacity-40"
        >
          Plan & progress
        </button>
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
      ) : !s.trainerRun ? (
        <>
          <LiveTimer session={s} receivedAt={trainee.receivedAt} />
          <p className="text-sm text-muted">{trainee.name} is training on their own.</p>
          <Button className="w-full" loading={busy} onClick={() => act('take')}>
            Take control
          </Button>
        </>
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
                    onChange={(v) => send(setPath, 'PATCH', { actualReps: Math.round(v * unit.factor) })}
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
                      onChange={(v) => send(setPath, 'PATCH', { actualWeightKg: v })}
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
                onClick={() => act('doneSet', { setId: hit.set.id })}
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
          <Button variant="secondary" size="sm" className="w-full" onClick={() => setEditing((v) => !v)}>
            {editing ? 'Hide sets' : 'Edit all sets'}
          </Button>
          {editing && (
            <SetEditor
              session={s}
              traineeId={trainee.id}
              send={send}
              workingId={hit?.set.id}
              onDone={(setId) => act('doneSet', { setId })}
              onMove={(setId) => act('startSet', { setId })}
            />
          )}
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
