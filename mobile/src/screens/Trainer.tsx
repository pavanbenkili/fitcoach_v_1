import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { LiveTimer } from '../components/LiveTimer';
import { TimerChoice } from '../components/TimerChoice';
import { Button, Card, Chip, Chips, Embedded, Field, Loading, Muted, Notice, Row, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { capitalize, goalTitle, localWeekday, WEEKDAYS_SHORT } from '../lib/format';
import { useFetch } from '../lib/hooks';
import { statusOf, useTraineeControls, useTrainees, type Row as Person } from '../lib/trainer';
import type { Me, Trainee, WorkoutMode } from '../lib/types';
import type { Nav } from '../nav';
import { PlanScreen } from './Plan';
import { ProgressScreen } from './Progress';

type Tab = 'workout' | 'schedule' | 'progress';

export function TrainerScreen({ navigation }: { navigation: Nav }) {
  const { rows, err, load, touch, change } = useTrainees();
  const [shown, setShown] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('workout');
  const [sheet, setSheet] = useState<'add' | 'info' | null>(null);
  useFocusEffect(useCallback(() => void load(), [load]));

  const trainee = rows?.find((r) => r.id === shown) ?? rows?.[0];
  if (!rows) return err ? <Screen><Notice>{err}</Notice><Button title="Try again" onPress={() => void load()} /></Screen> : <Loading />;

  return (
    <Screen onRefresh={() => void load()}>
      {err ? <Notice>{err}</Notice> : null}
      <Chips>
        {rows.map((r) => (
          <Chip key={r.id} label={`${r.session ? '● ' : ''}${r.name.split(' ')[0]}`} selected={r.id === trainee?.id} onPress={() => { setShown(r.id); setSheet(null); }} />
        ))}
        <Chip label="+ Add user" selected={sheet === 'add'} onPress={() => setSheet(sheet === 'add' ? null : 'add')} />
      </Chips>

      {sheet === 'add' ? (
        <AddUser onAdded={async () => { touch(); await load(); setSheet(null); }} />
      ) : null}

      {!trainee ? (
        <Muted center>No users yet. Ask a user to open Profile → Trainer → Get 6-digit code.</Muted>
      ) : (
        <>
          <Row>
            <T size={22} weight="800" style={{ flex: 1 }} lines={1}>{trainee.name}</T>
            <Button title={sheet === 'info' ? 'Close' : 'About'} variant="ghost" onPress={() => setSheet(sheet === 'info' ? null : 'info')} />
          </Row>
          <Muted>{statusOf(trainee.session)}</Muted>
          {sheet === 'info' ? (
            <Info key={trainee.id} trainee={trainee} navigation={navigation} onRemoved={() => { setSheet(null); change(trainee.id, null); }} />
          ) : null}
          <Chips>
            {(['workout', 'schedule', 'progress'] as const).map((t) => <Chip key={t} label={capitalize(t)} selected={tab === t} onPress={() => setTab(t)} />)}
          </Chips>
          {tab === 'workout' ? (
            <Workout key={trainee.id} trainee={trainee} navigation={navigation} onChanged={(next) => change(trainee.id, next)} onSending={touch} onStale={() => void load()} />
          ) : !trainee.hasProfile ? (
            <Notice tone="info">{trainee.name} has not finished their setup yet.</Notice>
          ) : (
            <Embedded.Provider value key={`${tab}-${trainee.id}`}>
              {tab === 'schedule' ? <PlanScreen navigation={navigation} as={trainee.id} /> : <ProgressScreen navigation={navigation} as={trainee.id} />}
            </Embedded.Provider>
          )}
        </>
      )}
    </Screen>
  );
}

/** Start a workout, or jump into the one that is running. */
function Workout({
  trainee,
  navigation,
  onChanged,
  onSending,
  onStale,
}: {
  trainee: Person;
  navigation: Nav;
  onChanged: (next: Trainee | null) => void;
  onSending: () => void;
  onStale: () => void;
}) {
  const { s, busy, err, act } = useTraineeControls({ trainee, onChanged, onSending, onStale });
  const [mode, setMode] = useState<WorkoutMode>('auto');
  const [dayId, setDayId] = useState<string | null>(null);
  const day = trainee.days.find((d) => d.id === dayId) ?? trainee.days.find((d) => d.weekday === localWeekday()) ?? trainee.days[0];
  const open = () => navigation.navigate('Focus', { id: trainee.id });

  if (!s && !trainee.hasProfile) return <Notice tone="info">{trainee.name} has not finished their setup yet.</Notice>;
  return (
    <Card>
      {err ? <Notice>{err}</Notice> : null}
      {s ? (
        <>
          <T size={18} weight="800">{s.name}</T>
          <LiveTimer session={s} receivedAt={trainee.receivedAt} />
          {s.trainerRun ? (
            <Button title="Open live workout" icon="chevron-forward" onPress={open} />
          ) : (
            <Button title="Take control" busy={busy} onPress={() => void act('take').then((ok) => ok && open())} />
          )}
        </>
      ) : !day ? (
        <Muted>No workouts planned yet. Set one up under Schedule.</Muted>
      ) : (
        <>
          <Muted>Choose a workout</Muted>
          <Chips>
            {trainee.days.map((d) => <Chip key={d.id} label={`${WEEKDAYS_SHORT[d.weekday]} · ${d.name}`} selected={d.id === day.id} onPress={() => setDayId(d.id)} />)}
          </Chips>
          <TimerChoice mode={mode} onChange={setMode} />
          <Button title="Start workout" icon="play" busy={busy} onPress={() => void act('start', { planDayId: day.id, mode }).then((ok) => ok && open())} />
        </>
      )}
    </Card>
  );
}

function AddUser({ onAdded }: { onAdded: () => Promise<void> }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function link() {
    setBusy(true);
    setErr(null);
    try {
      await api('/trainer/trainees', { body: { code } });
      await onAdded();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Card>
      <Muted>The user opens Profile → Trainer → Get 6-digit code.</Muted>
      <Field label="6-digit code" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" />
      {err ? <Notice>{err}</Notice> : null}
      <Button title="Add user" busy={busy} disabled={code.length !== 6} onPress={link} />
    </Card>
  );
}

function Info({ trainee, navigation, onRemoved }: { trainee: Trainee; navigation: Nav; onRemoved: () => void }) {
  const { data, error } = useFetch<Me>('/me', trainee.id);
  const [asking, setAsking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const p = data?.profile;
  async function remove() {
    try {
      await api(`/trainer/trainees/${trainee.id}`, { method: 'DELETE' });
      onRemoved();
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <Card>
      <Muted>{trainee.email}</Muted>
      {error || err ? <Notice>{error ?? err}</Notice> : null}
      {p ? (
        <>
          <T>{goalTitle(p.goal)} · {capitalize(p.experience)}{p.age ? ` · ${p.age} yrs` : ''}</T>
          <T>{Math.round(p.heightCm)} cm · {Math.round(p.weightKg)} kg · {capitalize(p.location)}</T>
          <T>{p.daysPerWeek} days · {p.sessionMinutes} min</T>
          <Muted>Injuries: {p.injuries.length ? p.injuries.map(capitalize).join(', ') : 'None'}</Muted>
          <Button title="Edit setup" variant="secondary" onPress={() => navigation.navigate('Setup', { as: trainee.id })} />
          <Button title="Edit exercises" variant="secondary" onPress={() => navigation.navigate('TraineeExercises', { as: trainee.id })} />
        </>
      ) : null}
      {asking ? (
        <Row>
          <Button title="Keep" variant="secondary" style={{ flex: 1 }} onPress={() => setAsking(false)} />
          <Button title="Remove" variant="danger" style={{ flex: 1 }} onPress={() => void remove()} />
        </Row>
      ) : (
        <Button title="Remove user" variant="ghost" onPress={() => setAsking(true)} />
      )}
    </Card>
  );
}
