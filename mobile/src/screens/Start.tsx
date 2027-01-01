import { useEffect, useState } from 'react';
import { HowTo } from '../components/HowTo';
import { TimerChoice } from '../components/TimerChoice';
import { Button, Card, Loading, Muted, Notice, Row, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { capitalize, prescription, unitFor } from '../lib/format';
import { useFetch } from '../lib/hooks';
import { readDayTargets, type DayTargets } from '../lib/setTargets';
import type { Exercise, Plan, Session, WorkoutMode } from '../lib/types';
import type { Nav } from '../nav';

export function StartScreen({ route, navigation }: { route: { params: { dayId: string } }; navigation: Nav }) {
  const { data: plan, loading, error } = useFetch<Plan | null>('/plans/active');
  const [mode, setMode] = useState<WorkoutMode>('auto');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [howto, setHowto] = useState<Exercise | null>(null);
  const day = plan?.days.find((d) => d.id === route.params.dayId);
  const [targets, setTargets] = useState<DayTargets>({});
  useEffect(() => {
    let cancelled = false;
    if (day) void readDayTargets(day.id, day.exercises.map(pe => pe.exercise.id)).then(value => { if (!cancelled) setTargets(value); });
    return () => { cancelled = true; };
  }, [day]);
  if (loading && !plan) return <Loading />;

  async function start() {
    setBusy(true);
    setErr(null);
    try {
      const s = await api<Session>('/workouts/start', { body: { planDayId: day!.id, mode }, loadingLabel: 'Preparing workout…' });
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
          <Button title={mode === 'auto' ? 'Start with timer' : 'Start without timer'} icon="play" busy={busy} disabled={!day?.exercises.length} onPress={start} />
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
                <Muted>{targets[pe.exercise.id] ? `${pe.sets} sets` : prescription(pe, pe.exercise)}</Muted>
              </Row>
              {targets[pe.exercise.id]?.map((target, i) => <Row key={i}>
                <Muted style={{ flex: 1 }}>Set {i + 1}</Muted>
                <T size={13} weight="700">{Math.round(target.reps / unitFor(pe.exercise).factor)} {unitFor(pe.exercise).unit}{pe.exercise.weighted && target.weight != null ? ` · ${target.weight} kg` : ''}</T>
              </Row>)}
              <Row>
                <Muted style={{ flex: 1 }}>{capitalize(pe.exercise.muscle)} · rest {pe.restSeconds}s</Muted>
                <Button title="How to" variant="ghost" onPress={() => setHowto(pe.exercise)} />
              </Row>
            </Card>
          ))}
          <TimerChoice mode={mode} onChange={setMode} />
        </>
      )}
      <HowTo exercise={howto} onClose={() => setHowto(null)} />
    </Screen>
  );
}
