import { useState } from 'react';
import { HowTo } from '../components/HowTo';
import { Button, Card, Choice, Loading, Muted, Notice, Row, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { capitalize, prescription } from '../lib/format';
import { useFetch } from '../lib/hooks';
import type { Exercise, Plan, Session, WorkoutMode } from '../lib/types';
import type { Nav } from '../nav';

export function StartScreen({ route, navigation }: { route: { params: { dayId: string } }; navigation: Nav }) {
  const { data: plan, loading, error } = useFetch<Plan | null>('/plans/active');
  const [mode, setMode] = useState<WorkoutMode>('normal');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [howto, setHowto] = useState<Exercise | null>(null);
  const day = plan?.days.find((d) => d.id === route.params.dayId);
  if (loading && !plan) return <Loading />;

  async function start() {
    setBusy(true);
    setErr(null);
    try {
      const s = await api<Session>('/workouts/start', { body: { planDayId: day!.id, mode } });
      (navigation as any).replace('Workout', { id: s.id });
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <Screen
      edges={['bottom']}
      footer={
        <>
          {err || error ? <Notice>{err ?? error}</Notice> : null}
          <Button title={`Start ${mode} workout`} icon="play" busy={busy} disabled={!day?.exercises.length} onPress={start} />
        </>
      }
    >
      {!day ? (
        <Muted>This day is no longer in your plan.</Muted>
      ) : (
        <>
          <T size={24} weight="800">{day.name}</T>
          <Muted>{day.focus} · ~{day.estMinutes} min · {day.exercises.length} moves</Muted>
          {day.exercises.map((pe) => (
            <Card key={pe.id}>
              <Row>
                <T weight="700" style={{ flex: 1 }}>{pe.exercise.name}</T>
                <Muted>{prescription(pe, pe.exercise)}</Muted>
              </Row>
              <Row>
                <Muted style={{ flex: 1 }}>{capitalize(pe.exercise.muscle)} · rest {pe.restSeconds}s</Muted>
                <Button title="How to" variant="ghost" onPress={() => setHowto(pe.exercise)} />
              </Row>
            </Card>
          ))}
          <T weight="700">How do you want to train?</T>
          <Choice title="Auto" blurb="Work and rest timers run automatically for each set." selected={mode === 'auto'} onPress={() => setMode('auto')} />
          <Choice title="Normal" blurb="You mark each set complete when you are ready." selected={mode === 'normal'} onPress={() => setMode('normal')} />
        </>
      )}
      <HowTo exercise={howto} onClose={() => setHowto(null)} />
    </Screen>
  );
}
