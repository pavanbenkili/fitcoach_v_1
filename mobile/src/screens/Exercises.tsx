import { useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '../lib/prefs';
import { DialRow } from '../components/Dial';
import { HowTo } from '../components/HowTo';
import { Button, Card, Chip, Chips, Field, IconButton, Loading, Muted, Notice, Row, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { capitalize } from '../lib/format';
import { useFetch } from '../lib/hooks';
import type { Exercise } from '../lib/types';
import { validateExerciseName } from '../lib/validate';

const MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'core', 'cardio'];
const GEAR = ['bodyweight', 'dumbbell', 'barbell', 'kettlebell', 'bands', 'cable_machine', 'smith_machine'];

export function ExercisesScreen({ route }: { route?: { params?: { as?: string } } }) {
  const as = route?.params?.as;
  const c = useColors();
  const all = useFetch<Exercise[]>('/exercises', as);
  const [muscle, setMuscle] = useState('chest');
  const [mine, setMine] = useState(false);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [howto, setHowto] = useState<Exercise | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [gear, setGear] = useState('bodyweight');
  const [rx, setRx] = useState({ sets: 3, reps: 10, rest: 75 });
  const [busy, setBusy] = useState(false);
  if (all.loading && !all.data) return <Loading />;

  const needle = q.trim().toLowerCase();
  const list = (all.data ?? [])
    .filter((e) => !mine || e.custom)
    .filter((e) => (needle ? `${e.name} ${e.muscle} ${e.equipment.join(' ').replace(/_/g, ' ')}`.toLowerCase().includes(needle) : mine || e.muscle === muscle))
    .slice(0, 40);

  async function run(work: () => Promise<unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await work();
      await all.reload();
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  function create() {
    const bad = validateExerciseName(name);
    if (bad) return setErr(bad);
    void run(async () => {
      await api('/exercises', {
        as,
        body: { name: name.trim(), muscle, equipment: gear, weighted: gear !== 'bodyweight', difficulty: 'intermediate', defaultSets: rx.sets, defaultReps: rx.reps, defaultRestSeconds: rx.rest },
      });
      setName('');
      setCreating(false);
      setMine(true);
    });
  }

  const fields = (label: string, v: typeof rx, set: (p: Partial<typeof rx>) => void, unit: 'reps' | 'sec' | 'min' = 'reps') => [
    { label: `${label} sets`, caption: 'Sets', unit: 'sets' as const, value: v.sets, min: 1, max: 10, onChange: (sets: number) => set({ sets }) },
    { label: `${label} ${unit}`, caption: unit === 'reps' ? 'Reps' : 'Time', unit, value: v.reps, min: 1, max: 100, onChange: (reps: number) => set({ reps }) },
    { label: `${label} rest`, caption: 'Rest', unit: 'sec' as const, value: v.rest, min: 0, max: 300, step: 5, onChange: (rest: number) => set({ rest }) },
  ];

  return (
    <Screen onRefresh={() => void all.reload()}>
      {all.error || err ? <Notice>{err ?? all.error}</Notice> : null}
      <T size={23} weight="800">Exercise library</T>
      <Field label="Search" value={q} onChangeText={setQ} placeholder="Name, muscle or equipment" />
      <Chips>
        <Chip label="All moves" selected={!mine} onPress={() => setMine(false)} />
        <Chip label="My exercises" selected={mine} onPress={() => setMine(true)} />
      </Chips>
      {!mine && !needle ? <Chips>{MUSCLES.map((m) => <Chip key={m} label={capitalize(m)} selected={muscle === m} onPress={() => setMuscle(m)} />)}</Chips> : null}

      {creating ? (
        <Card>
          <Field label="Exercise name" value={name} onChangeText={setName} maxLength={80} />
          <Muted>Muscle</Muted>
          <Chips>{MUSCLES.map((m) => <Chip key={m} label={capitalize(m)} selected={muscle === m} onPress={() => setMuscle(m)} />)}</Chips>
          <Muted>Equipment</Muted>
          <Chips>{GEAR.map((g) => <Chip key={g} label={capitalize(g)} selected={gear === g} onPress={() => setGear(g)} />)}</Chips>
          <DialRow fields={fields('New exercise', rx, (p) => setRx((r) => ({ ...r, ...p })))} />
          <Button title="Save exercise" busy={busy} onPress={create} />
          <Button title="Cancel" variant="ghost" onPress={() => setCreating(false)} />
        </Card>
      ) : (
        <Button title="Create my own exercise" icon="add" variant="secondary" onPress={() => setCreating(true)} />
      )}

      {!list.length ? <Muted>No exercises here yet.</Muted> : null}
      {list.map((e) => (
        <Card key={e.id}>
          <Row>
            <View style={{width:44,height:44,borderRadius:12,backgroundColor:c.primarySoft,alignItems:'center',justifyContent:'center'}}><Ionicons name={e.type==='steady_cardio'||e.type==='interval_cardio'?'walk':'barbell'} color={c.primary} size={24}/></View>
            <View style={{flex:1,gap:3}}><T size={10} weight="800" color={c.primary}>{capitalize(e.muscle).toUpperCase()}</T><T weight="800">{e.name}</T></View>
            <IconButton name="help" label={`How to ${e.name}`} onPress={() => setHowto(e)} />
            <IconButton name={open === e.id ? 'chevron-up' : 'options'} label={`Defaults for ${e.name}`} onPress={() => setOpen(open === e.id ? null : e.id)} />
          </Row>
          <Muted>
            {capitalize(e.muscle)} · {e.defaultSets} × {e.defaultReps} · rest {e.defaultRestSeconds}s
          </Muted>
          {open === e.id ? (
            <>
              <DialRow
                fields={fields(
                  e.name,
                  { sets: e.defaultSets, reps: e.defaultReps, rest: e.defaultRestSeconds },
                  (p) => void run(() => api(`/exercises/${e.id}`, { method: 'PATCH', as, body: { defaultSets: p.sets, defaultReps: p.reps, defaultRestSeconds: p.rest } })),
                  e.type === 'steady_cardio' ? 'min' : e.metric === 'time' ? 'sec' : 'reps',
                )}
              />
              <Muted>These fill in when you add this move to your plan.</Muted>
              {e.custom ? <Button title="Delete exercise" variant="danger" busy={busy} onPress={() => void run(() => api(`/exercises/${e.id}`, { method: 'DELETE', as }))} /> : null}
            </>
          ) : null}
        </Card>
      ))}
      <HowTo exercise={howto} onClose={() => setHowto(null)} />
    </Screen>
  );
}
