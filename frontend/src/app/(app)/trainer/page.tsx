'use client';

import { Info, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { TraineeInfo } from '@/components/trainer/TraineeInfo';
import { TraineeProgress } from '@/components/trainer/TraineeProgress';
import { TraineeSchedule } from '@/components/trainer/TraineeSchedule';
import { TraineeWorkout } from '@/components/trainer/TraineeWorkout';
import { Button, Notice, Segmented, Sheet, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { initials, personColor } from '@/lib/people';
import { SHOWN_KEY, statusOf, useTrainees } from '@/lib/trainer';

type Tab = 'workout' | 'schedule' | 'progress';

export default function TrainerPage() {
  const router = useRouter();
  const { me, acting } = useAuth();
  const isTrainer = !!me?.user.isTrainer;
  const { rows, err, load, touch, change } = useTrainees(isTrainer);
  const [shown, setShown] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('workout');
  const [sheet, setSheet] = useState<'add' | 'info' | null>(null);

  useEffect(() => setShown(sessionStorage.getItem(SHOWN_KEY)), []);

  // While editing a user, `me` is that user; wait for the trainer's own account to come back.
  if (!isTrainer) return acting ? <Spinner /> : <Notice>Trainer access required. Ask an admin to give it to you.</Notice>;

  const index = Math.max(0, rows?.findIndex((r) => r.id === shown) ?? 0);
  const trainee = rows?.[index];
  const show = (id: string) => {
    setShown(id);
    sessionStorage.setItem(SHOWN_KEY, id);
    // A workout you are running opens straight on the live screen.
    if (rows?.find((r) => r.id === id)?.session?.trainerRun) router.push('/focus');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Trainer</h1>
        <button type="button" aria-label="Add user" onClick={() => setSheet('add')} className="pressable btn-3d-secondary grid h-10 w-10 place-items-center rounded-full">
          <UserPlus className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {err && <Notice>{err}</Notice>}

      {!rows ? (
        !err && <Spinner />
      ) : !trainee ? (
        <div className="surface-3d rounded-[28px] p-8 text-center">
          <p className="text-muted">No users yet. Ask a user to open You → Trainer → Get 6-digit code.</p>
          <Button className="mt-4" onClick={() => setSheet('add')} icon={<UserPlus className="h-4 w-4" />}>
            Add user
          </Button>
        </div>
      ) : (
        <>
          {/* Users: swipe sideways and tap one. A dot marks who is training. */}
          <div className="scrollbar-none -mx-3 flex gap-3 overflow-x-auto px-3 py-2">
            {rows.map((r, i) => {
              const picked = r.id === trainee.id;
              return (
                <button key={r.id} type="button" aria-pressed={picked} aria-label={`${r.name}, ${statusOf(r.session)}`} onClick={() => show(r.id)} className="w-16 shrink-0 text-center">
                  <span
                    className={cn('relative mx-auto grid h-14 w-14 place-items-center rounded-full text-base font-bold text-white transition', !picked && 'opacity-45')}
                    style={{ backgroundColor: personColor(i), boxShadow: picked ? `0 0 0 3px rgb(var(--bg)), 0 0 0 5px ${personColor(i)}` : undefined }}
                  >
                    {initials(r.name)}
                    {r.session && <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-bg bg-emerald-500" aria-hidden />}
                  </span>
                  <span className={cn('mt-1.5 block truncate text-xs', picked ? 'font-semibold' : 'text-muted')}>{r.name.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xl font-semibold">{trainee.name}</h2>
              <p className="text-xs text-muted">{statusOf(trainee.session)}</p>
            </div>
            <button type="button" aria-label={`About ${trainee.name}`} onClick={() => setSheet('info')} className="pressable grid h-10 w-10 shrink-0 place-items-center rounded-full bg-soft">
              <Info className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <Segmented<Tab>
            label="View"
            value={tab}
            onChange={setTab}
            className="flex w-full"
            options={[
              { value: 'workout', label: 'Workout' },
              { value: 'schedule', label: 'Schedule' },
              { value: 'progress', label: 'Progress' },
            ]}
          />

          {/* A new key per user, so nothing from one user carries over to the next. */}
          <div key={trainee.id}>
            {tab === 'workout' ? (
              <TraineeWorkout
                trainee={trainee}
                onChanged={(next) => change(trainee.id, next)}
                onSending={touch}
                onStale={() => void load()}
                onPlan={() => setTab('schedule')}
              />
            ) : !trainee.hasProfile ? (
              <Notice tone="info">{trainee.name} has not finished their setup yet.</Notice>
            ) : tab === 'schedule' ? (
              <TraineeSchedule traineeId={trainee.id} onSaved={() => void load()} />
            ) : (
              <TraineeProgress traineeId={trainee.id} />
            )}
          </div>

          {sheet === 'info' && (
            <TraineeInfo
              key={`info-${trainee.id}`}
              trainee={trainee}
              onClose={() => setSheet(null)}
              onRemoved={() => {
                setSheet(null);
                change(trainee.id, null);
              }}
            />
          )}
        </>
      )}

      <AddUserSheet
        open={sheet === 'add'}
        onClose={() => setSheet(null)}
        onAdded={async () => {
          touch();
          await load();
          setSheet(null);
        }}
      />
    </div>
  );
}

function AddUserSheet({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => Promise<void> }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function link(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api('/trainer/trainees', { body: { code } });
      setCode('');
      await onAdded();
    } catch (x) {
      setErr((x as Error).message);
    }
    setBusy(false);
  }

  return (
    <Sheet open={open} onClose={onClose} title="Add user">
      <p className="mb-3 text-sm text-muted">The user opens You → Trainer → Get 6-digit code.</p>
      <form onSubmit={link} className="space-y-3">
        <input
          aria-label="6-digit code from the user"
          placeholder="000000"
          inputMode="numeric"
          autoComplete="off"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          className="num well-3d h-14 w-full rounded-full text-center text-2xl tracking-[0.4em] outline-none"
        />
        {err && <Notice>{err}</Notice>}
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={code.length !== 6}>
          Add user
        </Button>
      </form>
    </Sheet>
  );
}
