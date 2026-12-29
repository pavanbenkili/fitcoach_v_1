import { useState } from 'react';
import { Text } from 'react-native';
import { HowTo } from '../components/HowTo';
import { Button, Card, Chip, Chips, Loading, Muted, Notice, Row, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { localWeekday, prescription, WEEKDAYS_LONG, WEEKDAYS_SHORT } from '../lib/format';
import { useFetch } from '../lib/hooks';
import { useColors } from '../lib/prefs';
import type { Exercise, Plan } from '../lib/types';
import type { Nav } from '../nav';

export function PlanScreen({ navigation, as }: { navigation: Nav; as?: string }) {
  const { me } = useAuth();
  const locked = !as && !!me?.trainingNow;
  const c = useColors();
  const { data: plan, loading, error, reload, setData } = useFetch<Plan | null>('/plans/active', as);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [howto, setHowto] = useState<Exercise | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);

  async function generate() {
    setBusy(true);
    setErr(null);
    try {
      setData(await api<Plan>('/plans/generate', { method: 'POST', as }));
      setConfirmNew(false);
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  if (loading && !plan) return <Loading />;
  const used = new Set(plan?.days.map((d) => d.weekday));

  return (
    <Screen onRefresh={() => void reload()}>
      {error || err ? <Notice>{error ?? err}</Notice> : null}
      <T size={22} weight="800">{plan?.name ?? 'No plan yet'}</T>
      {!plan && !locked ? <Button title="Generate starter plan" icon="sparkles" busy={busy} onPress={generate} /> : null}

      {plan?.days.map((d) => (
        <Card key={d.id} style={d.weekday === localWeekday() ? { borderColor: c.primary, borderWidth: 2 } : undefined}>
          <Muted>{WEEKDAYS_LONG[d.weekday].toUpperCase()}</Muted>
          <T size={19} weight="800">{d.name}</T>
          <Muted>{d.focus} · ~{d.estMinutes} min</Muted>
          {d.exercises.map((pe) => (
            <Row key={pe.id}>
              <Text accessibilityRole="button" onPress={() => setHowto(pe.exercise)} style={{ flex: 1, color: c.primary, fontSize: 15, fontWeight: '600' }}>
                {pe.exercise.name}
              </Text>
              <Muted>{prescription(pe, pe.exercise)} · {pe.restSeconds}s</Muted>
            </Row>
          ))}
          {locked ? null : (
            <Row>
              {as ? null : <Button title="Start" icon="play" style={{ flex: 1 }} onPress={() => navigation.navigate('Start', { dayId: d.id })} />}
              <Button title="Edit" icon="create" variant="secondary" style={{ flex: 1 }} onPress={() => navigation.navigate('PlanEditor', { weekday: d.weekday, as })} />
            </Row>
          )}
        </Card>
      ))}

      {used.size < 7 && !locked && (
        <Card>
          <T weight="700">Add a training day</T>
          <Chips>
            {WEEKDAYS_SHORT.map((label, weekday) =>
              used.has(weekday) ? null : <Chip key={label} label={label} selected={false} onPress={() => navigation.navigate('PlanEditor', { weekday, as })} />,
            )}
          </Chips>
        </Card>
      )}

      {plan && !locked ? (
        confirmNew ? (
          <Card>
            <T>A new starter plan replaces your current one.</T>
            <Button title="Replace my plan" variant="danger" busy={busy} onPress={generate} />
            <Button title="Keep current plan" variant="ghost" onPress={() => setConfirmNew(false)} />
          </Card>
        ) : (
          <Button title="New starter plan" variant="ghost" icon="refresh" onPress={() => setConfirmNew(true)} />
        )
      ) : null}
      <HowTo exercise={howto} onClose={() => setHowto(null)} />
    </Screen>
  );
}
