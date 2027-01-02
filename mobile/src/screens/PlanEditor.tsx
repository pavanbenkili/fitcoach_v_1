import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { DialRow } from '../components/Dial';
import { Button, Card, Field, IconButton, Loading, Muted, Notice, Row, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { capitalize, WEEKDAYS_LONG } from '../lib/format';
import type { Exercise, Me, Plan, PlanExercise } from '../lib/types';
import { editTarget, makeTargets, readDayTargets, writeDayTargets, type DayTargets, type PlannedSet } from '../lib/setTargets';
import { useColors } from '../lib/prefs';
import { validatePlanName } from '../lib/validate';
import type { Nav } from '../nav';

interface Item {
  exerciseId: string;
  name: string;
  muscle: string;
  sets: number;
  targetReps: number;
  weighted: boolean;
  targets: PlannedSet[];
  restSeconds: number;
  /** Cardio is stored in seconds but picked in minutes. */
  factor: number;
  unit: 'reps' | 'sec' | 'min';
}

const unitOf = (e: Exercise) => (e.type === 'steady_cardio' ? 'min' : e.metric === 'time' ? 'sec' : 'reps');
const item = (e: Exercise, sets: number, targetReps: number, restSeconds: number): Item => ({
  exerciseId: e.id,
  name: e.name,
  muscle: e.muscle,
  sets,
  targetReps,
  weighted: e.weighted,
  targets: makeTargets(sets, targetReps),
  restSeconds,
  unit: unitOf(e),
  factor: unitOf(e) === 'min' ? 60 : 1,
});
const fromPlan = (pe: PlanExercise, targets: DayTargets = {}) => ({
  ...item(pe.exercise, pe.sets, pe.targetReps ?? pe.repMax, pe.restSeconds),
  targets: makeTargets(pe.sets, pe.targetReps ?? pe.repMax, targets[pe.exercise.id]),
});

export function PlanEditorScreen({ route, navigation }: { route: { params: { weekday: number; as?: string } }; navigation: Nav }) {
  const { weekday, as } = route.params;
  const c = useColors();
  const [extras, setExtras] = useState<Record<string, DayTargets>>({});
  const [plan, setPlan] = useState<Plan | null>(null);
  const [ready, setReady] = useState(false);
  const [catalogue, setCatalogue] = useState<Exercise[]>([]);
  const [owned, setOwned] = useState<string[]>([]);
  const [planName, setPlanName] = useState('My plan');
  const [dayName, setDayName] = useState(WEEKDAYS_LONG[weekday]);
  const [focus, setFocus] = useState('Custom');
  const [items, setItems] = useState<Item[]>([]);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    Promise.all([api<Plan | null>('/plans/active', { as }), api<Exercise[]>('/exercises', { as }), api<Me>('/me', { as })])
      .then(async ([p, exercises, me]) => {
        const entries = await Promise.all((p?.days ?? []).map(async d => [d.id, await readDayTargets(d.id, d.exercises.map(pe => pe.exercise.id))] as const));
        const stored = Object.fromEntries(entries);
        setExtras(stored);
        setPlan(p);
        setCatalogue(exercises);
        setOwned(me.equipment);
        if (p) setPlanName(p.name);
        const day = p?.days.find((d) => d.weekday === weekday);
        if (day) {
          setDayName(day.name);
          setFocus(day.focus || 'Custom');
          setItems(day.exercises.map(pe => fromPlan(pe, stored[day.id])));
        }
        setReady(true);
      })
      .catch((e) => {
        setErr((e as Error).message);
        setLoadFailed(true);
      });
  }, [weekday, as]);

  const patch = (i: number, p: Partial<Item>) => setItems((list) => list.map((x, n) => (n === i ? { ...x, ...p } : x)));
  const editSet = <K extends 'reps' | 'weight'>(i: number, n: number, field: K, value: PlannedSet[K]) =>
    setItems(list => list.map((x, j) => j === i ? { ...x, targets: editTarget(x.targets, n, field, value) } : x));
  const changeCount = (i: number, sets: number) => setItems(list => list.map((x, j) => j === i ? { ...x, sets, targets: makeTargets(sets, x.targetReps, x.targets) } : x));
  const move = (i: number, dir: 1 | -1) =>
    setItems((list) => {
      const next = [...list];
      const j = i + dir;
      if (j < 0 || j >= next.length) return list;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  function add(e: Exercise) {
    const factor = unitOf(e) === 'min' ? 60 : 1;
    const reps = e.defaultReps * (factor === 60 && e.defaultReps <= 120 ? 60 : 1);
    setItems((list) => [...list, item(e, Math.min(10, Math.max(1, e.defaultSets)), Math.max(1, reps), Math.min(600, e.defaultRestSeconds))]);
    setAdding(false);
    setQ('');
  }

  async function save() {
    const bad = validatePlanName(planName) ?? (items.length ? null : 'Add at least one exercise.');
    if (bad) return setErr(bad);
    setBusy(true);
    setErr(null);
    const clean = (list: Item[]) => list.map(({ exerciseId, sets, targets, restSeconds }) => ({ exerciseId, sets, targetReps: Math.max(1, Math.round(targets[0].reps)), restSeconds }));
    const edited = { weekday, name: dayName.trim() || WEEKDAYS_LONG[weekday], focus: focus.trim() || 'Custom', exercises: clean(items) };
    // The API takes the whole week, so the other days are sent back unchanged.
    const others = (plan?.days ?? [])
      .filter((d) => d.weekday !== weekday)
      .map((d) => ({ weekday: d.weekday, name: d.name, focus: d.focus || 'Custom', exercises: clean(d.exercises.map(pe => fromPlan(pe, extras[d.id]))) }));
    try {
      const saved = await api<Plan>('/plans/custom', { method: 'POST', as, loadingLabel: 'Saving workout plan…', body: { name: planName.trim(), days: [...others, edited].sort((a, b) => a.weekday - b.weekday) } });
      // The API creates new day IDs on save; carry the custom rows to the new IDs.
      await Promise.all(saved.days.map(d => {
        const old = plan?.days.find(day => day.weekday === d.weekday);
        const targets = d.weekday === weekday
          ? Object.fromEntries(items.map(x => [x.exerciseId, x.targets]))
          : old ? extras[old.id] ?? {} : {};
        return writeDayTargets(d.id, targets);
      }));
      navigation.goBack();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  if (!ready) return loadFailed ? <Screen><Notice>{err}</Notice></Screen> : <Loading />;

  const needle = q.trim().toLowerCase();
  const matches = catalogue
    .filter((e) => !items.some((x) => x.exerciseId === e.id))
    .filter((e) => (needle ? `${e.name} ${e.muscle} ${e.equipment.join(' ')}`.toLowerCase().includes(needle) : e.custom || !owned.length || e.equipment.every((k) => k === 'bodyweight' || owned.includes(k))))
    .slice(0, 30);

  return (
    <Screen
      edges={['bottom']}
      footer={
        <>
          {err ? <Notice>{err}</Notice> : null}
          <Button title="Save targets" icon="checkmark" busy={busy} onPress={save} />
        </>
      }
    >
      <Muted>{WEEKDAYS_LONG[weekday].toUpperCase()} · other days stay as they are</Muted>
      <Field label="Plan name" value={planName} onChangeText={setPlanName} maxLength={80} />
      <Field label="Day name" value={dayName} onChangeText={setDayName} maxLength={60} />

      {items.map((x, i) => (
        <Card key={x.exerciseId}>
          <Row style={{ gap: 4 }}>
            <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor:c.primarySoft, alignItems:"center", justifyContent:"center" }}><Ionicons name="barbell" size={22} color={c.primary}/></View>
            <View style={{ flex:1 }}><T weight="800">{x.name}</T><Muted size={11}>{x.sets} sets · {capitalize(x.muscle)}</Muted></View>
            <IconButton name="arrow-up" label={`Move ${x.name} up`} onPress={() => move(i, -1)} />
            <IconButton name="arrow-down" label={`Move ${x.name} down`} onPress={() => move(i, 1)} />
            <IconButton name="trash" label={`Remove ${x.name}`} onPress={() => setItems((l) => l.filter((_, n) => n !== i))} />
          </Row>
          <DialRow
            fields={[
              { label: `${x.name} rest`, caption: 'Rest', unit: 'sec', value: x.restSeconds, min: 0, max: 300, step: 5, onChange: (restSeconds) => patch(i, { restSeconds }) },
              { label: `${x.name} sets`, caption: 'Sets', unit: 'sets', value: x.sets, min: 1, max: 10, onChange: (sets) => changeCount(i, sets) },
            ]}
          />
          <Row style={{ gap: 5, marginTop: 4 }}>
            <Muted size={10} style={{ width: 26 }}>SET</Muted>
            <Muted size={10} style={{ flex: 1, textAlign: 'center' }}>TARGET {x.unit.toUpperCase()}</Muted>
            {x.weighted ? <Muted size={10} style={{ flex: 1, textAlign: 'center' }}>TARGET KG</Muted> : null}
          </Row>
          {x.targets.map((target, n) => (
            <View key={n} style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 5 }}>
              <DialRow captions={false} leading={<T weight="800" style={{ width: 26 }}>{n + 1}</T>} fields={[
                { label: `${x.name} · Set ${n + 1} target`, unit: x.unit, value: Math.round(target.reps / x.factor), min: 1, max: x.unit === 'reps' ? 50 : x.unit === 'sec' ? 300 : 120, step: x.unit === 'sec' ? 5 : 1, onChange: v => editSet(i, n, 'reps', v * x.factor) },
                ...(x.weighted ? [{ label: `${x.name} · Set ${n + 1} target weight`, unit: 'kg' as const, value: target.weight, min: 0, max: 300, step: 2.5, allowClear: true as const, onChange: (v: number | null) => editSet(i, n, 'weight', v) }] : []),
              ]}/>
            </View>
          ))}
          <View style={{padding:12, borderRadius:11, backgroundColor:c.primarySoft, gap:4}}><T size={12} weight="800" color={c.primary}>Smart copy</T><Muted size={11}>Set 1 fills untouched sets. Individual edits are kept.</Muted></View>
        </Card>
      ))}

      {adding ? (
        <Card>
          <Field label="Search exercises" value={q} onChangeText={setQ} autoFocus />
          {matches.map((e) => <Button key={e.id} title={`${e.name} · ${capitalize(e.muscle)}`} variant="secondary" onPress={() => add(e)} />)}
          {!matches.length ? <Muted>No matches.</Muted> : null}
          <Button title="Cancel" variant="ghost" onPress={() => setAdding(false)} />
        </Card>
      ) : items.length < 12 ? (
        <Button title="Add exercise" icon="add" variant="secondary" onPress={() => setAdding(true)} />
      ) : null}
    </Screen>
  );
}
