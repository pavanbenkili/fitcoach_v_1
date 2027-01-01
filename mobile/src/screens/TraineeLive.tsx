import { useCallback, useEffect, useState } from 'react';
import { LiveTimer } from '../components/LiveTimer';
import { Card, Loading, Muted, Notice, Row, Screen, T } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { unitFor } from '../lib/format';
import { useLive } from '../lib/live';
import { stopTimerNotice } from '../lib/notification';
import type { Session } from '../lib/types';

/** What a user sees while a trainer runs their workout: everything, with nothing to change. */
export function TraineeLive({ id, trainer }: { id: string; trainer: string }) {
  const [data, setData] = useState<{ session: Session; at: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData({ session: await api<Session>(`/workouts/${id}`, { silent: true }), at: Date.now() });
      setError(null);
    } catch (e) {
      const gone = e instanceof ApiError && e.status === 404;
      if (gone) setData(null);
      setError(gone ? 'This workout was cancelled.' : (e as Error).message);
    }
  }, [id]);
  useEffect(() => void load(), [load]);
  useEffect(() => stopTimerNotice(), []);
  useLive(() => void load());

  const session = data?.session;
  return (
    <Screen edges={['bottom']} onRefresh={() => void load()}>
      <Notice tone="info">{trainer} is controlling this workout. You can view only.</Notice>
      {error ? <Notice>{error}</Notice> : null}
      {!session ? (
        error ? null : <Loading />
      ) : (
        <>
          <T size={24} weight="800">{session.name}</T>
          <Card>
            {session.status === 'completed' ? (
              <T size={18} weight="800">Workout done · {session.totals.setsDone}/{session.totals.setsTotal} sets</T>
            ) : (
              <LiveTimer session={session} receivedAt={data!.at} />
            )}
          </Card>
          {session.exercises.map((ex) => {
            const { factor, unit } = unitFor(ex.exercise);
            return (
              <Card key={ex.exercise.id}>
                <T weight="700">{ex.exercise.name}</T>
                {ex.sets.map((s) => (
                  <Row key={s.id}>
                    <Muted style={{ flex: 1 }}>Set {s.setNumber}</Muted>
                    <T>
                      {Math.round((s.completed ? (s.actualReps ?? 0) : s.targetReps) / factor)} {unit}
                      {ex.exercise.weighted && s.actualWeightKg != null ? ` × ${s.actualWeightKg} kg` : ''}
                      {s.completed ? '  ✓' : ''}
                    </T>
                  </Row>
                ))}
              </Card>
            );
          })}
        </>
      )}
    </Screen>
  );
}
