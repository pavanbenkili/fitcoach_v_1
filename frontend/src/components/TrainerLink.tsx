'use client';

import { UserRoundCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button, Notice, Surface } from './ui';

/** On the profile page: give a trainer your code, or leave your trainer. */
export function TrainerLink() {
  const { me, refresh } = useAuth();
  const [code, setCode] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const trainer = me?.trainer;

  // While a code is on screen, watch for the trainer joining.
  useEffect(() => {
    if (!code || trainer) return;
    const id = window.setInterval(() => void refresh(), 3000);
    return () => window.clearInterval(id);
  }, [code, trainer, refresh]);

  if (me?.user.isTrainer) return null;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setErr(null);
    try {
      await action();
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <Surface>
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <UserRoundCheck className="h-4 w-4" aria-hidden /> Trainer
      </h2>
      {trainer ? (
        <>
          <p className="mt-1 text-sm text-muted">
            <span className="font-semibold text-ink">{trainer.name}</span> is your trainer. While they run your workout, you can view only.
          </p>
          {asking ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">Leave this trainer?</span>
              <Button
                size="sm"
                loading={busy}
                onClick={() =>
                  void run(async () => {
                    await api('/me/trainer', { method: 'DELETE' });
                    setCode(null);
                    setAsking(false);
                    await refresh();
                  })
                }
              >
                Yes, leave
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setAsking(false)}>
                No
              </Button>
            </div>
          ) : (
            <Button className="mt-3" size="sm" variant="secondary" onClick={() => setAsking(true)}>
              Leave trainer
            </Button>
          )}
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">Get a code and tell it to your trainer. It works once, for 10 minutes.</p>
          {code && <p className="num mt-3 text-4xl font-bold tracking-[0.3em]">{code}</p>}
          <Button
            className="mt-3"
            loading={busy}
            onClick={() => void run(async () => setCode((await api<{ code: string }>('/me/trainer/code', { method: 'POST' })).code))}
          >
            {code ? 'New code' : 'Get 6-digit code'}
          </Button>
        </>
      )}
      {err && (
        <div className="mt-3">
          <Notice>{err}</Notice>
        </div>
      )}
    </Surface>
  );
}
