'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, Notice, Sheet, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { capitalize, goalTitle } from '@/lib/format';
import { useFetch } from '@/lib/hooks';
import type { Me, Trainee } from '@/lib/types';

/** Everything about the user that is not needed during a workout. */
export function TraineeInfo({ trainee, onClose, onRemoved }: { trainee: Trainee; onClose: () => void; onRemoved: () => void }) {
  const router = useRouter();
  const { startActing } = useAuth();
  const { data, error } = useFetch<Me>('/me', trainee.id);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const p = data?.profile;

  const facts: [string, string | number | null | undefined][] = p
    ? [
        ['Goal', goalTitle(p.goal)],
        ['Level', capitalize(p.experience)],
        ['Age', p.age],
        ['Gender', p.gender && capitalize(p.gender)],
        ['Height', `${Math.round(p.heightCm)} cm`],
        ['Weight', `${Math.round(p.weightKg)} kg`],
        ['Trains at', capitalize(p.location)],
        ['Plan', `${p.daysPerWeek} days · ${p.sessionMinutes} min`],
        ['Injuries', p.injuries.length ? p.injuries.map(capitalize).join(', ') : 'None'],
      ]
    : [];

  async function remove() {
    setBusy(true);
    setErr(null);
    try {
      await api(`/trainer/trainees/${trainee.id}`, { method: 'DELETE' });
      onRemoved();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Sheet open onClose={onClose} title={trainee.name}>
      <p className="text-sm text-muted">{trainee.email}</p>
      {(error || err) && (
        <div className="mt-3">
          <Notice>{error ?? err}</Notice>
        </div>
      )}
      {!data && !error ? (
        <div className="grid place-items-center py-6">
          <Spinner />
        </div>
      ) : (
        <dl className="mt-3 grid grid-cols-2 gap-2">
          {facts
            .filter(([, v]) => v != null && v !== '')
            .map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-soft/60 px-3 py-2">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{k}</dt>
                <dd className="text-sm font-semibold">{v}</dd>
              </div>
            ))}
        </dl>
      )}

      <div className="mt-4 flex flex-col gap-2">
        {trainee.hasProfile && (
          <Button variant="secondary" onClick={() => void startActing({ id: trainee.id, name: trainee.name }).then(() => router.push('/exercises'))}>
            Edit profile & exercises
          </Button>
        )}
        {asking ? (
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setAsking(false)}>
              Keep
            </Button>
            <Button variant="danger" className="flex-1" loading={busy} onClick={remove}>
              Remove user
            </Button>
          </div>
        ) : (
          <Button variant="ghost" onClick={() => setAsking(true)}>
            Remove user
          </Button>
        )}
      </div>
    </Sheet>
  );
}
