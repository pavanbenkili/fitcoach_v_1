import { useState, useEffect } from 'react';
import { Button, Chip, Chips, Choice, Field, Muted, Notice, ProgressBar, Screen, T, Loading } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { CATEGORY_LABEL, GOALS, INJURY_AREAS, capitalize, cmToFtIn, ftInToCm, kgToLb, lbToKg } from '../lib/format';
import { useFetch } from '../lib/hooks';
import type { EquipmentItem, Experience, Goal, Me } from '../lib/types';
import { validateAge, validateName } from '../lib/validate';
import type { Nav } from '../nav';

const STEPS = ['About you', 'Your goal', 'Your schedule', 'Where you train', 'Equipment', 'Review'];
const LEVELS: { key: Experience; title: string; blurb: string }[] = [
  { key: 'beginner', title: 'Beginner', blurb: 'New to training, or coming back after a long break' },
  { key: 'intermediate', title: 'Intermediate', blurb: 'Training regularly for the past 6 months or more' },
  { key: 'advanced', title: 'Advanced', blurb: 'Years of consistent, structured training' },
];
const round = (n: number) => Math.round(n * 10) / 10;

/** A user's own setup, or (with `as`) a trainer editing it for them. */
export function OnboardingScreen({ navigation, route }: { navigation: Nav; route?: { params?: { as?: string } } }) {
  const { me, refresh } = useAuth();
  const as = route?.params?.as;
  if (as) return <TraineeSetup as={as} navigation={navigation} />;
  return <Wizard navigation={navigation} me={me} refresh={refresh} />;
}

function TraineeSetup({ as, navigation }: { as: string; navigation: Nav }) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => void api<Me>('/me', { as }).then(setMe).catch((e) => setError(e.message)), [as]);
  if (!me) return error ? <Screen><Notice>{error}</Notice></Screen> : <Loading />;
  return <Wizard navigation={navigation} me={me} refresh={async () => {}} as={as} />;
}

function Wizard({ navigation, me, refresh, as }: { navigation: Nav; me: Me | null; refresh: () => Promise<void>; as?: string }) {
  const p = me?.profile;
  const editing = !!p;
  const equipment = useFetch<EquipmentItem[]>('/equipment');
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState(() => ({
    name: me?.user.name ?? '',
    age: p?.age ? String(p.age) : '',
    gender: p?.gender ?? '',
    heightUnit: 'cm' as 'cm' | 'ft',
    cm: p ? String(Math.round(p.heightCm)) : '',
    ft: '',
    inch: '',
    weightUnit: 'kg' as 'kg' | 'lb',
    weight: p ? String(round(p.weightKg)) : '',
    goal: (p?.goal ?? '') as Goal | '',
    experience: (p?.experience ?? '') as Experience | '',
    days: p?.daysPerWeek ?? 3,
    minutes: p?.sessionMinutes ?? 45,
    location: (p?.location ?? '') as '' | 'home' | 'gym',
    equipment: me?.equipment ?? [],
    injuries: p?.injuries ?? [],
  }));
  const set = (patch: Partial<typeof f>) => {
    setError(null);
    setF((prev) => ({ ...prev, ...patch }));
  };
  const toggle = (list: string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

  const heightCm = () => {
    const cm = f.heightUnit === 'cm' ? parseFloat(f.cm) : ftInToCm(parseFloat(f.ft || '0'), parseFloat(f.inch || '0'));
    return cm >= 100 && cm <= 250 ? round(cm) : null;
  };
  const weightKg = () => {
    const raw = parseFloat(f.weight.replace(',', '.'));
    const kg = f.weightUnit === 'kg' ? raw : lbToKg(raw);
    return kg >= 30 && kg <= 300 ? round(kg) : null;
  };

  const problem = () => {
    if (step === 0) {
      return (
        validateName(f.name) ??
        validateAge(f.age) ??
        (heightCm() === null ? 'Enter a height between 100 and 250 cm.' : null) ??
        (weightKg() === null ? 'Enter a weight between 30 and 300 kg (66 to 660 lb).' : null)
      );
    }
    if (step === 1 && !f.goal) return 'Pick the goal that matters most right now.';
    if (step === 2 && !f.experience) return 'Choose your experience level.';
    if (step === 3 && !f.location) return 'Choose where you will train.';
    return null;
  };

  function next() {
    const bad = problem();
    if (bad) return setError(bad);
    setError(null);
    setStep(step + 1);
  }

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      await api('/profile', {
        method: 'PUT',
        as,
        body: {
          name: f.name.trim(),
          age: f.age ? Number(f.age) : undefined,
          gender: f.gender || undefined,
          heightCm: heightCm(),
          weightKg: weightKg(),
          experience: f.experience,
          goal: f.goal,
          location: f.location,
          daysPerWeek: f.days,
          sessionMinutes: f.minutes,
          injuries: f.injuries,
          equipment: f.equipment,
        },
      });
      // Seed a weekly split from the profile; it can be edited on the Plan tab.
      await api('/plans/generate', { method: 'POST', as }).catch(() => {});
      await refresh();
      if (editing) navigation.goBack();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const gym = f.location === 'gym';
  const items = (equipment.data ?? []).filter((e) => gym || e.homeFriendly);

  return (
    <Screen
      edges={['bottom']}
      footer={
        <>
          {error ? <Notice>{error}</Notice> : null}
          {step === STEPS.length - 1 ? (
            <Button title={editing ? 'Save and rebuild my plan' : 'Create my plan'} busy={busy} onPress={finish} />
          ) : (
            <Button title="Continue" onPress={next} />
          )}
          {step > 0 ? <Button title="Back" variant="ghost" disabled={busy} onPress={() => { setError(null); setStep(step - 1); }} /> : null}
        </>
      }
    >
      <Muted>Step {step + 1} of {STEPS.length} · {STEPS[step]}</Muted>
      <ProgressBar value={((step + 1) / STEPS.length) * 100} />

      {step === 0 && (
        <>
          <Field label="Your name" value={f.name} onChangeText={(name) => set({ name })} />
          <Field label="Age (optional)" value={f.age} onChangeText={(age) => set({ age })} keyboardType="number-pad" />
          <T weight="600">Gender (optional)</T>
          <Chips>
            {['male', 'female', 'other'].map((g) => (
              <Chip key={g} label={capitalize(g)} selected={f.gender === g} onPress={() => set({ gender: f.gender === g ? '' : g })} />
            ))}
          </Chips>
          <T weight="600">Height unit</T>
          <Chips>
            <Chip label="cm" selected={f.heightUnit === 'cm'} onPress={() => {
              const cm = ftInToCm(parseFloat(f.ft || '0'), parseFloat(f.inch || '0'));
              set({ heightUnit: 'cm', cm: f.heightUnit === 'ft' && cm > 0 ? String(Math.round(cm)) : f.cm });
            }} />
            <Chip label="ft / in" selected={f.heightUnit === 'ft'} onPress={() => {
              const cm = parseFloat(f.cm);
              const v = cm > 0 ? cmToFtIn(cm) : null;
              set({ heightUnit: 'ft', ft: v ? String(v.ft) : f.ft, inch: v ? String(v.inch) : f.inch });
            }} />
          </Chips>
          {f.heightUnit === 'cm' ? (
            <Field label="Height (cm)" value={f.cm} onChangeText={(cm) => set({ cm })} keyboardType="decimal-pad" />
          ) : (
            <>
              <Field label="Feet" value={f.ft} onChangeText={(ft) => set({ ft })} keyboardType="number-pad" />
              <Field label="Inches" value={f.inch} onChangeText={(inch) => set({ inch })} keyboardType="number-pad" />
            </>
          )}
          <T weight="600">Weight unit</T>
          <Chips>
            {(['kg', 'lb'] as const).map((u) => (
              <Chip key={u} label={u} selected={f.weightUnit === u} onPress={() => {
                if (u === f.weightUnit) return;
                const v = parseFloat(f.weight);
                set({ weightUnit: u, weight: Number.isFinite(v) ? String(round(u === 'lb' ? kgToLb(v) : lbToKg(v))) : f.weight });
              }} />
            ))}
          </Chips>
          <Field label={`Weight (${f.weightUnit})`} value={f.weight} onChangeText={(weight) => set({ weight })} keyboardType="decimal-pad" />
        </>
      )}

      {step === 1 && GOALS.map((g) => <Choice key={g.key} title={g.title} blurb={g.blurb} selected={f.goal === g.key} onPress={() => set({ goal: g.key })} />)}

      {step === 2 && (
        <>
          {LEVELS.map((l) => <Choice key={l.key} title={l.title} blurb={l.blurb} selected={f.experience === l.key} onPress={() => set({ experience: l.key })} />)}
          <T weight="600">Workouts per week</T>
          <Chips>{[2, 3, 4, 5, 6].map((d) => <Chip key={d} label={String(d)} selected={f.days === d} onPress={() => set({ days: d })} />)}</Chips>
          <T weight="600">Time per workout</T>
          <Chips>{[30, 45, 60, 75, 90].map((m) => <Chip key={m} label={`${m} min`} selected={f.minutes === m} onPress={() => set({ minutes: m })} />)}</Chips>
        </>
      )}

      {step === 3 && (
        <>
          <Choice title="At home" blurb="Bodyweight, dumbbells, bands, or whatever you own" selected={f.location === 'home'} onPress={() => {
            const home = new Set((equipment.data ?? []).filter((e) => e.homeFriendly).map((e) => e.key));
            set({ location: 'home', equipment: f.equipment.filter((k) => home.has(k)) });
          }} />
          <Choice title="At the gym" blurb="Machines, cables, barbells and more" selected={gym} onPress={() => set({ location: 'gym' })} />
        </>
      )}

      {step === 4 && (
        <>
          <Muted>{gym ? 'Tick everything you can use.' : 'No equipment? Skip this. Bodyweight workouts work well.'}</Muted>
          {equipment.error ? <Notice>{equipment.error}</Notice> : null}
          {gym && <Button title="Select all" variant="secondary" onPress={() => set({ equipment: items.map((e) => e.key) })} />}
          {Object.keys(CATEGORY_LABEL).map((cat) => {
            const group = items.filter((e) => e.category === cat);
            return group.length ? (
              <Chips key={cat}>
                <Muted style={{ width: '100%' }}>{CATEGORY_LABEL[cat]}</Muted>
                {group.map((e) => <Chip key={e.key} label={e.name} selected={f.equipment.includes(e.key)} onPress={() => set({ equipment: toggle(f.equipment, e.key) })} />)}
              </Chips>
            ) : null;
          })}
        </>
      )}

      {step === 5 && (
        <>
          <T size={20} weight="800">Anything we should avoid?</T>
          <Chips>{INJURY_AREAS.map((a) => <Chip key={a.key} label={a.label} selected={f.injuries.includes(a.key)} onPress={() => set({ injuries: toggle(f.injuries, a.key) })} />)}</Chips>
          <Muted>For pain or an injury, check with a doctor or physiotherapist first.</Muted>
          <Muted>
            {GOALS.find((g) => g.key === f.goal)?.title} · {capitalize(f.experience)} · {f.days} days a week, {f.minutes} min · {gym ? 'Gym' : 'Home'}
          </Muted>
        </>
      )}
    </Screen>
  );
}
