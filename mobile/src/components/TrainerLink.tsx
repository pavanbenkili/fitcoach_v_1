import { useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useLive } from '../lib/live';
import { Button, Card, Muted, Notice, Row, T } from './ui';

/** On the profile screen: give a trainer your code, or leave your trainer. */
export function TrainerLink() {
  const { me, refresh } = useAuth();
  const [code, setCode] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const trainer = me?.trainer;

  // While a code is on screen, watch for the trainer joining.
  useLive(() => void refresh(true), !!code && !trainer);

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
    <Card>
      <T weight="800">Trainer</T>
      {trainer ? (
        <>
          <Muted>{trainer.name} is your trainer. While they run your workout, you can view only.</Muted>
          {asking ? (
            <Row>
              <Button title="Yes, leave" variant="danger" busy={busy} style={{ flex: 1 }} onPress={() => void run(async () => {
                await api('/me/trainer', { method: 'DELETE' });
                setCode(null);
                setAsking(false);
                await refresh();
              })} />
              <Button title="No" variant="secondary" style={{ flex: 1 }} onPress={() => setAsking(false)} />
            </Row>
          ) : (
            <Button title="Leave trainer" variant="secondary" onPress={() => setAsking(true)} />
          )}
        </>
      ) : (
        <>
          <Muted>Get a code and tell it to your trainer. It works once, for 10 minutes.</Muted>
          {code ? <T size={36} weight="800" center style={{ letterSpacing: 8 }}>{code}</T> : null}
          <Button title={code ? 'New code' : 'Get 6-digit code'} busy={busy} onPress={() => void run(async () => setCode((await api<{ code: string }>('/me/trainer/code', { method: 'POST' })).code))} />
        </>
      )}
      {err ? <Notice>{err}</Notice> : null}
    </Card>
  );
}
