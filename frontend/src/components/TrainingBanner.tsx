'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { personColor } from '@/lib/people';
import type { Trainee } from '@/lib/types';
import { Button } from './ui';

/** Says who is in control: a trainer editing a user, or a user whose workout the trainer is running. */
export function TrainingBanner() {
  const { me, acting, stopActing, startActing } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [people, setPeople] = useState<Trainee[]>([]);

  useEffect(() => {
    if (acting) void api<Trainee[]>('/trainer/trainees').then(setPeople).catch(() => {});
  }, [acting]);

  if (acting) {
    const color = personColor(people.findIndex((p) => p.id === acting.id));
    return (
      <div className="mb-3 space-y-2 rounded-2xl border-2 bg-soft px-3 py-2" style={{ borderColor: color }}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold" style={{ color }}>Editing {acting.name}’s training</p>
          <Button size="sm" variant="secondary" onClick={() => void stopActing().then(() => router.push('/trainer'))}>
            Done
          </Button>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {people.map((p, i) => p.hasProfile && (
            <button
              key={p.id}
              type="button"
              aria-pressed={p.id === acting.id}
              aria-label={`Switch to ${p.name}`}
              onClick={() => void startActing({ id: p.id, name: p.name })}
              className={cn('shrink-0 rounded-full border-2 px-3 py-1.5 text-xs font-semibold', p.id !== acting.id && 'bg-bg')}
              style={{ borderColor: personColor(i), ...(p.id === acting.id ? { backgroundColor: personColor(i), color: '#fff' } : {}) }}
            >
              {p.name}
            </button>
          ))}
          {pathname !== '/onboarding' && (
            <Link href="/onboarding" className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold underline">
              Edit setup
            </Link>
          )}
        </div>
      </div>
    );
  }
  if (!me?.trainer || !me.trainingNow) return null;
  return (
    <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-primary-soft px-3 py-2 ring-1 ring-primary/30">
      <p className="text-sm">
        <span className="font-semibold">{me.trainer.name}</span> is running your workout. View only.
      </p>
      <WatchLive />
    </div>
  );
}

function WatchLive() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    void api<{ id: string } | null>('/workouts/active').then((s) => setId(s?.id ?? null)).catch(() => {});
  }, []);
  return id ? (
    <Link href={`/workout?id=${id}`} className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-sm font-semibold text-on-primary">
      Watch live
    </Link>
  ) : null;
}
