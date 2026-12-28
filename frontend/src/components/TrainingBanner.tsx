'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Session } from '@/lib/types';
import { Button } from './ui';

/** Says who is in control: a trainer editing a user, or a user whose trainer is in charge. */
export function TrainingBanner() {
  const { me, acting, stopActing, refresh } = useAuth();
  const router = useRouter();
  const [live, setLive] = useState<string | null>(null);
  const trainer = acting ? null : me?.trainer;

  useEffect(() => {
    if (!trainer?.id) return setLive(null);
    let alive = true;
    const check = async () => {
      try {
        const s = await api<Session | null>('/workouts/active');
        if (alive) setLive(s?.id ?? null);
      } catch {}
    };
    void check();
    const id = window.setInterval(() => void check(), 5000);
    // Less often: notice when the trainer link has ended.
    const who = window.setInterval(() => void refresh(), 20000);
    return () => {
      alive = false;
      window.clearInterval(id);
      window.clearInterval(who);
    };
  }, [trainer?.id, refresh]);

  if (acting) {
    return (
      <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-amber-400/20 px-3 py-2 ring-1 ring-amber-400/50">
        <p className="text-sm font-semibold">Editing {acting.name}’s training</p>
        <Button size="sm" variant="secondary" onClick={() => void stopActing().then(() => router.push('/trainer'))}>
          Done
        </Button>
      </div>
    );
  }
  if (!trainer) return null;
  return (
    <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-primary-soft px-3 py-2 ring-1 ring-primary/30">
      <p className="text-sm">
        <span className="font-semibold">{trainer.name}</span> controls your training. View only.
      </p>
      {live && (
        <Link href={`/workout?id=${live}`} className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-sm font-semibold text-on-primary">
          Watch live
        </Link>
      )}
    </div>
  );
}
