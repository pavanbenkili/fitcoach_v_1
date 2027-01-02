import { Ionicons } from '@expo/vector-icons';
import { ForgeArt } from '../components/ForgeArt';
import { Flip, Float, Spin } from '../components/motion';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';
import { DialRow, type DialField, type Unit } from '../components/Dial';
import { HowTo } from '../components/HowTo';
import { PHASE_COLOR, Ring, type Phase } from '../components/Ring';
import { Button, Card, Field, IconButton, Loading, Muted, Notice, ProgressBar, Row, Screen, Stat, T } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { TraineeLive } from './TraineeLive';
import { clock, formatKg, unitFor } from '../lib/format';
import { showTimerNotice, stopTimerNotice } from '../lib/notification';
import { actualEdits } from '../lib/setRules';
import { deviceData, readDayTargets, type DayTargets } from '../lib/setTargets';
import { buzz, usePrefs } from '../lib/prefs';
import type { Exercise, Session, SessionExercise, SetEntry } from '../lib/types';
import type { Nav } from '../nav';

/** A work or rest countdown. `pausedAt` freezes it; `pausedMs` is time already spent paused. */
type Guide = { kind: 'work' | 'rest'; setId: string; startedAt: number; durationSec: number; pausedAt?: number; pausedMs?: number };
type Draft = { weight: number | null; target: number; targetWeight: number | null; reps: number | null; repsOverride?: boolean; weightOverride?: boolean };
const draftKey = (sessionId: string, setId: string) => `fitcoach_draft_${sessionId}_${setId}`;

const elapsedOf = (g: Guide, now: number) => ((g.pausedAt ?? now) - g.startedAt - (g.pausedMs ?? 0)) / 1000;

function draftOf(ex: SessionExercise, s: SetEntry, drafts: Record<string, Draft>, targets: DayTargets): Draft {
  if (!s.completed && drafts[s.id]) return drafts[s.id];
  const { factor } = unitFor(ex.exercise);
  const planned = targets[ex.exercise.id]?.[s.setNumber - 1];
  const target = Math.round((s.completed ? s.targetReps : planned?.reps ?? s.targetReps ?? s.repMax) / factor);
  // The old API pre-fills unfinished actual reps with the target. Do not
  // interpret that prefill as an actual set; only explicit edits count.
  const actual = s.completed || (s.actualReps != null && s.actualReps !== s.targetReps) ? s.actualReps : null;
  return { weight: s.actualWeightKg, target, targetWeight: planned ? planned.weight : s.targetWeightKg, reps: actual != null && actual > 0 ? Math.round(actual / factor) : null };
}

function workSeconds(ex: SessionExercise, d: Draft): number {
  const e = ex.exercise;
  if (e.type === 'steady_cardio') return Math.max(60, d.target * 60);
  if (e.metric === 'time') return Math.max(20, d.target);
  return Math.min(120, Math.max(45, Math.round(d.target * 4 + (e.compound ? 25 : 15))));
}

const queueOf = (s: Session) => s.exercises.flatMap((ex) => ex.sets.map((set) => ({ ex, set })));

function nextSet(s: Session, afterId?: string) {
  const q = queueOf(s);
  const start = afterId ? q.findIndex((x) => x.set.id === afterId) + 1 : 0;
  return q.slice(start).find((x) => !x.set.completed) ?? q.find((x) => !x.set.completed) ?? null;
}

const range = (e: Exercise): { min: number; max: number; step: number; unit: Unit } =>
  e.type === 'steady_cardio' ? { min: 5, max: 45, step: 5, unit: 'min' } : e.metric === 'time' ? { min: 5, max: 300, step: 5, unit: 'sec' } : { min: 1, max: 50, step: 1, unit: 'reps' };

/** Current time, ticking every `ms` in step with `anchor` so a slow tick still lands on the second. */
function useNow(active: boolean, ms: number, anchor: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      id = setTimeout(tick, ms - ((((t - anchor) % ms) + ms) % ms) + 5);
    };
    tick();
    return () => clearTimeout(id);
  }, [active, ms, anchor]);
  return now;
}

function Elapsed({ since }: { since: string }) {
  const start = new Date(since).getTime();
  const now = useNow(true, 1000, start);
  return <>{clock(Math.max(0, now - start) / 1000)}</>;
}

/* The countdown is kept on the phone, so leaving the screen or closing the app does not lose it. */
const guideKey = (id: string) => `guide_${id}`;
const store = {
  get: async (k: string) => (Platform.OS === 'web' ? localStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: async (k: string, v: string | null) => {
    if (Platform.OS === 'web') v ? localStorage.setItem(k, v) : localStorage.removeItem(k);
    else if (v) await SecureStore.setItemAsync(k, v);
    else await SecureStore.deleteItemAsync(k);
  },
};

/** Who is in control decides what this screen shows. */
export function WorkoutScreen(props: { route: { params: { id: string } }; navigation: Nav }) {
  const { me } = useAuth();
  return me?.trainingNow && me.trainer ? <TraineeLive id={props.route.params.id} trainer={me.trainer.name} /> : <OwnWorkout {...props} />;
}

function OwnWorkout({ route, navigation }: { route: { params: { id: string } }; navigation: Nav }) {
  const { id } = route.params;
  const { colors: c, prefs, set: setPrefs } = usePrefs();
  const { width } = useWindowDimensions();
  const [session, setSession] = useState<Session | null>(null);
  const [guide, setGuide] = useState<Guide | null>(null);
  const [restored, setRestored] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [targets, setTargets] = useState<DayTargets>({});
  const draftRef = useRef<Record<string, Draft>>({});
  const [log, setLog] = useState(true);
  const [showOtherExercises, setShowOtherExercises] = useState(false);
  const [sheet, setSheet] = useState<'finish' | 'discard' | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [howto, setHowto] = useState<Exercise | null>(null);
  const saving = useRef(false);
  const advanced = useRef('');

  const load = useCallback(async () => {
    setErr(null);
    try {
      const result = await api<Session>(`/workouts/${id}`, { loadingLabel: 'Loading workout…' });
      const stored = await Promise.all(queueOf(result).map(async ({ set }) => [set.id, await deviceData.get<Draft>(draftKey(id, set.id))] as const));
      const nextDrafts: Record<string, Draft> = {};
      for (const [setId, draft] of stored) if (draft) nextDrafts[setId] = draft;
      const planTargets = result.planDayId ? await readDayTargets(result.planDayId, result.exercises.map(ex => ex.exercise.id)) : {};
      draftRef.current = nextDrafts;
      setDrafts(nextDrafts);
      setTargets(planTargets);
      setSession(result);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [id]);
  useEffect(() => void load(), [load]);

  useEffect(() => {
    store
      .get(guideKey(id))
      .then((raw) => {
        if (!raw) return;
        const saved: Guide = JSON.parse(raw);
        // Long finished while away: start that step again rather than ticking a set off unseen.
        if (saved.pausedAt || elapsedOf(saved, Date.now()) < saved.durationSec + 60) setGuide(saved);
      })
      .catch(() => {})
      .finally(() => setRestored(true));
  }, [id]);
  useEffect(() => {
    if (restored) void store.set(guideKey(id), guide ? JSON.stringify(guide) : null).catch(() => {});
  }, [guide, restored, id]);

  // A countdown saved on the phone never applies to a workout without the timer.
  useEffect(() => {
    if (session && session.mode !== 'auto' && guide) setGuide(null);
  }, [session, guide]);

  const active = session?.status === 'in_progress';
  const paused = !!guide?.pausedAt;
  const isAuto = session?.mode === 'auto';
  const now = useNow(!!guide && !paused, prefs.powerSave ? 1000 : 200, guide ? guide.startedAt + (guide.pausedMs ?? 0) : 0);
  const left = guide ? Math.min(guide.durationSec, Math.max(0, Math.ceil(guide.durationSec - elapsedOf(guide, now)))) : 0;
  const fill = guide ? (elapsedOf(guide, now) / Math.max(1, guide.durationSec)) * 100 : 0;

  // Power saving lets the screen sleep between sets; a running timer keeps it on.
  const awake = active && (!prefs.powerSave || (!!guide && !paused));
  useEffect(() => {
    if (!awake) return;
    void activateKeepAwakeAsync('workout').catch(() => {});
    return () => void deactivateKeepAwake('workout').catch(() => {});
  }, [awake]);

  // One notification on the lock screen follows the timer.
  useEffect(() => {
    if (!restored || !session) return;
    if (session.status !== 'in_progress') return stopTimerNotice();
    const hit = guide ? queueOf(session).find((x) => x.set.id === guide.setId) : null;
    const shown = (guide?.kind === 'rest' ? nextSet(session, guide.setId) : hit) ?? nextSet(session);
    const { setsDone: done, setsTotal: total } = session.totals;
    const mode = !guide ? 'idle' : guide.pausedAt ? 'paused' : guide.kind;
    const word = !guide ? (session.mode !== 'auto' ? 'WORKOUT' : done ? 'READY' : 'GET READY') : guide.pausedAt ? 'PAUSED' : guide.kind === 'work' ? 'WORKING' : 'RESTING';
    void showTimerNotice({
      mode,
      title: shown ? `${word} · ${shown.ex.exercise.name}` : 'ALL SETS DONE',
      detail: shown ? `${guide?.kind === 'rest' ? 'Next: ' : ''}Set ${shown.set.setNumber} of ${shown.ex.sets.length} · ${done}/${total} sets done` : `${done}/${total} sets done`,
      startedAt: new Date(session.startedAt).getTime(),
      endAt: guide ? guide.startedAt + (guide.pausedMs ?? 0) + guide.durationSec * 1000 : 0,
      duration: guide ? guide.durationSec * 1000 : 0,
      remaining: guide ? Math.max(0, guide.durationSec - elapsedOf(guide, Date.now())) * 1000 : 0,
      percent: total ? Math.round((done / total) * 100) : 0,
      saver: prefs.powerSave,
    });
  }, [restored, session, guide, prefs.powerSave]);

  const begin = useCallback((kind: 'work' | 'rest', setId: string, durationSec: number) => {
    setGuide({ kind, setId, startedAt: Date.now(), durationSec });
    buzz(kind === 'work' ? [0, 80, 60, 80] : 150);
  }, []);
  const startWork = useCallback(
    (ex: SessionExercise, set: SetEntry) => {
      begin('work', set.id, workSeconds(ex, draftOf(ex, set, drafts, targets)));
      setLog(true);
    },
    [begin, drafts, targets],
  );

  async function patchSet(s: SetEntry, body: Record<string, unknown>, label = 'Saving set…') {
    const next = await api<Session>(`/workouts/${id}/sets/${s.id}`, { method: 'PATCH', body, loadingLabel: label });
    setSession(next);
    return next;
  }

  async function completeSet(ex: SessionExercise, s: SetEntry) {
    if (saving.current || s.completed) return;
    const d = draftOf(ex, s, draftRef.current, targets);
    if (d.reps == null || d.reps <= 0 || (ex.exercise.weighted && d.weight == null)) {
      setLog(true);
      setErr(`Enter actual ${unitFor(ex.exercise).unit}${ex.exercise.weighted ? ' and weight' : ''} for ${ex.exercise.name}, set ${s.setNumber} before completing it.`);
      return;
    }
    saving.current = true;
    setBusy(true);
    setErr(null);
    try {
      const { factor } = unitFor(ex.exercise);
      const next = await patchSet(s, {
        targetReps: d.target * factor,
        actualReps: d.reps * factor,
        completed: true,
        ...(ex.exercise.weighted ? { actualWeightKg: d.weight } : {}),
      }, `Saving ${ex.exercise.name}…`);
      const rest = !isAuto || ex.exercise.type === 'interval_cardio' ? 0 : ex.restSeconds;
      if (rest > 0) begin('rest', s.id, rest);
      else {
        const following = nextSet(next, s.id);
        if (isAuto && following) startWork(following.ex, following.set);
        else setGuide(null);
        if (!following) setSheet('finish');
      }
    } catch (e) {
      setErr((e as Error).message);
      setGuide(null);
    }
    saving.current = false;
    setBusy(false);
  }

  async function undoSet(s: SetEntry) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setErr(null);
    try {
      await patchSet(s, { completed: false });
      setGuide(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function afterRest(setId: string) {
    if (!session) return;
    const following = nextSet(session, setId);
    if (following && isAuto) startWork(following.ex, following.set);
    else setGuide(null);
    if (!following) setSheet('finish');
  }

  // Auto mode starts the first unfinished set by itself.
  useEffect(() => {
    if (!restored || !session || !active || !isAuto || guide || saving.current || sheet) return;
    const next = nextSet(session);
    if (next) startWork(next.ex, next.set);
  }, [restored, session, active, isAuto, guide, sheet, startWork]);

  // Countdown reached zero.
  useEffect(() => {
    if (!session || !guide || paused || left > 0 || saving.current) return;
    const key = `${guide.kind}:${guide.setId}:${guide.startedAt}`;
    if (advanced.current === key) return;
    advanced.current = key;
    buzz([0, 200, 100, 200]);
    if (guide.kind === 'rest') afterRest(guide.setId);
    else if (isAuto) {
      const hit = queueOf(session).find((x) => x.set.id === guide.setId);
      if (hit) setLog(true); // timer ending does not mean the set was actually performed
    }
  });

  useEffect(() => {
    if (!paused && left >= 1 && left <= 3) buzz(30);
  }, [left, paused]);

  const togglePause = () =>
    setGuide((g) => {
      if (!g) return g;
      if (!g.pausedAt) return { ...g, pausedAt: Date.now() };
      return { ...g, pausedAt: undefined, pausedMs: (g.pausedMs ?? 0) + Date.now() - g.pausedAt };
    });

  function saveField(ex: SessionExercise, s: SetEntry, field: 'reps' | 'weight', value: number | null) {
    if (s.completed) return;
    setErr(null);
    const previous = draftRef.current;
    const edits = actualEdits(ex.sets, s, row => draftOf(ex, ex.sets.find(item => item.id === row.id)!, previous, targets), field, value);
    const next = { ...previous, ...edits };
    draftRef.current = next;
    setDrafts(next);
    // Keep pending actual entries across app restarts; only completing a set
    // sends its actual values to the server.
    void Promise.all(Object.entries(edits).map(([setId, draft]) => deviceData.set(draftKey(id, setId), draft))).catch(() => setErr('Could not save the draft on this device. Keep this workout open until you log the set.'));
  }

  async function addSet(ex: SessionExercise) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      const next = await api<Session>(`/workouts/${id}/exercises/${ex.exercise.id}/sets`, { method: 'POST', loadingLabel: `Adding ${ex.exercise.name} set…` });
      const added = next.exercises.find(x => x.exercise.id === ex.exercise.id)?.sets.at(-1);
      if (added && !ex.sets.some(x => x.id === added.id)) {
        const first = draftOf(ex, ex.sets[0], draftRef.current, targets);
        const draft = { ...first, repsOverride: false, weightOverride: false };
        draftRef.current = { ...draftRef.current, [added.id]: draft };
        setDrafts(draftRef.current);
        void deviceData.set(draftKey(id, added.id), draft).catch(() => {});
      }
      setSession(next);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function finish() {
    setBusy(true);
    setErr(null);
    try {
      setSession(await api<Session>(`/workouts/${id}/finish`, { body: { notes: notes.trim() || undefined }, loadingLabel: 'Saving workout…' }));
      setGuide(null);
      setSheet(null);
      void Promise.all(Object.keys(draftRef.current).map(setId => deviceData.remove(draftKey(id, setId)))).catch(() => {});
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  async function discard() {
    setBusy(true);
    try {
      await api(`/workouts/${id}`, { method: 'DELETE' });
      await store.set(guideKey(id), null);
      stopTimerNotice();
      void Promise.all(Object.keys(draftRef.current).map(setId => deviceData.remove(draftKey(id, setId)))).catch(() => {});
      navigation.goBack();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  if (!session) {
    return err ? (
      <Screen>
        <Notice>{err}</Notice>
        <Button title="Try again" onPress={() => void load()} />
      </Screen>
    ) : (
      <Loading />
    );
  }

  const { setsDone, setsTotal } = session.totals;

  if (session.status === 'completed') {
    const seconds = session.durationSec ?? (session.durationMin ?? 0) * 60;
    return (
      <Screen edges={['bottom']} footer={<Button title="Done" onPress={() => navigation.goBack()} />}>
        <View style={{ alignItems: 'center', paddingVertical: 12 }}>
          <Spin>
            <Ionicons name="trophy" size={96} color="#fbbf24" />
          </Spin>
        </View>
        <T size={28} weight="800" center>Workout done</T>
        <Muted>{session.name}</Muted>
        <Row style={{ flexWrap: 'wrap' }}>
          <Stat label="Sets" value={setsDone} />
          <Stat label="Time" value={clock(seconds)} />
          <Stat label="Lifted" value={formatKg(session.totals.volume)} />
        </Row>
        {session.exercises.map((ex) => {
          const { factor, unit } = unitFor(ex.exercise);
          const done = ex.sets.filter((s) => s.completed);
          return done.length ? (
            <Card key={ex.exercise.id}>
              <T size={18} weight="800">{ex.exercise.name}</T>
              <Muted>{done.length} of {ex.sets.length} sets completed</Muted>
              <Row style={{gap:5}}>
                {['SET', `TGT ${unit.toUpperCase()}`, `ACT ${unit.toUpperCase()}`, ...(ex.exercise.weighted ? ['TGT KG','ACT KG'] : [])].map(h=><Muted key={h} size={10} weight="700" style={{flex:1,textAlign:'center'}}>{h}</Muted>)}
              </Row>
              {done.map(s => <Row key={s.id} style={{gap:5,paddingVertical:8,borderTopWidth:1,borderColor:c.line}}>
                {[s.setNumber, Math.round(s.targetReps/factor), s.actualReps == null ? '—' : Math.round(s.actualReps/factor), ...(ex.exercise.weighted ? [s.targetWeightKg ?? '—',s.actualWeightKg ?? '—'] : [])].map((n,i)=><T key={i} size={14} center style={{flex:1}} weight={i===2 || i===4?'800':'400'} color={i===1 || i===3?c.muted:c.ink}>{n}</T>)}
              </Row>)}
              <T weight="700">Actual {unit} by set</T>
              <Row style={{height:100,alignItems:'flex-end',gap:6}}>
                {done.map(s => <View key={s.id} style={{flex:1,alignItems:'center',gap:3}}>
                  <T size={10} weight="700">{s.actualReps==null?'—':Math.round(s.actualReps/factor)}</T>
                  <View style={{width:'75%',height:Math.max(2,65*(s.actualReps??0)/Math.max(1,...done.map(x=>x.actualReps??0))),backgroundColor:c.primary,borderRadius:6}}/>
                  <Muted size={10}>Set {s.setNumber}</Muted>
                </View>)}
              </Row>
            </Card>
          ) : null;
        })}
        {session.notes ? <Card><T>{session.notes}</T></Card> : null}
      </Screen>
    );
  }

  const current = guide ? queueOf(session).find((x) => x.set.id === guide.setId) ?? null : nextSet(session);
  const phase: Phase = guide ? guide.kind : current ? 'idle' : 'done';
  const upNext = guide?.kind === 'rest' ? nextSet(session, guide.setId) : null;
  const shownEx = guide?.kind === 'rest' ? upNext : current;
  const activeSetId = guide?.kind === 'rest' ? undefined : current?.set.id;
  const label = paused ? 'PAUSED' : { work: left ? 'WORKING' : 'TIME’S UP', rest: 'RESTING', idle: !isAuto ? 'WORKOUT TIME' : setsDone ? 'READY' : 'GET READY', done: 'ALL SETS DONE' }[phase];
  const tint = PHASE_COLOR[phase];
  const ringSize = Math.min(width - 48, 320);
  const openFinish = () => {
    setErr(null);
    setSheet('finish');
  };

  const action =
    phase === 'work' && current
      ? { title: `Complete set ${current.set.setNumber}`, icon: 'checkmark' as const, onPress: () => void completeSet(current.ex, current.set) }
      : phase === 'rest'
        ? { title: 'Skip rest', icon: 'play-skip-forward' as const, onPress: () => afterRest(guide!.setId) }
        : current && !isAuto
          ? { title: `Complete set ${current.set.setNumber}`, icon: 'checkmark' as const, onPress: () => void completeSet(current.ex, current.set) }
          : current
          ? { title: setsDone ? 'Start next set' : 'Start first set', icon: 'play' as const, onPress: () => startWork(current.ex, current.set) }
          : { title: 'Finish workout', icon: 'flag' as const, onPress: openFinish };

  const footer =
    sheet === 'finish' ? (
      <>
        <T weight="800">Finish workout? {setsDone} of {setsTotal} sets done.</T>
        <Field label="Notes (optional)" value={notes} onChangeText={setNotes} maxLength={1000} />
        <Button title="Save workout" busy={busy} onPress={finish} />
        <Row>
          <Button title="Keep training" variant="secondary" style={{ flex: 1 }} onPress={() => setSheet(null)} />
          <Button title="Discard" variant="ghost" style={{ flex: 1 }} onPress={() => setSheet('discard')} />
        </Row>
      </>
    ) : sheet === 'discard' ? (
      <>
        <T weight="800">Delete everything logged in this workout?</T>
        <Button title="Discard workout" variant="danger" busy={busy} onPress={discard} />
        <Button title="Go back" variant="ghost" onPress={() => setSheet('finish')} />
      </>
    ) : (
      <>
        <Button title={action.title} icon={action.icon} busy={busy} onPress={action.onPress} />
        {guide ? <Button title={paused ? 'Resume timer' : 'Pause timer'} icon={paused ? 'play' : 'pause'} variant="secondary" onPress={togglePause} /> : null}
      </>
    );

  return (
    <Screen edges={['bottom']} footer={footer}>
      <Row>
        <View style={{ flex: 1 }}>
          <T size={21} weight="800" lines={1}>{session.name}</T>
          <Muted>
            Workout in progress · {isAuto ? 'Timer' : 'Manual'}
          </Muted>
        </View>
        <IconButton name="battery-half" label="Power saving mode" active={prefs.powerSave} onPress={() => setPrefs({ powerSave: !prefs.powerSave })} />
        <IconButton name={log ? 'timer' : 'list'} label={log ? 'Show timer' : 'Show set log'} onPress={() => setLog(!log)} />
        {setsDone > 0 ? <IconButton name="flag" label="Finish" onPress={openFinish} /> : null}
      </Row>
      <Row><Muted size={11} weight="700" style={{flex:1}}>SET PROGRESS</Muted><T size={12} weight="800">{setsDone} / {setsTotal}</T><Muted size={12}><Elapsed since={session.startedAt}/></Muted></Row>
      <ProgressBar value={setsTotal ? (setsDone / setsTotal) * 100 : 0} />
      {err ? <Notice>{err}</Notice> : null}

      {log ? <Card style={{gap:12}}>
        <Row>
          <View style={{ flex: 1, gap:5 }}>
            <T size={10} weight="800" color={c.primary}>{phase === 'rest' ? 'UP NEXT' : 'CURRENT EXERCISE'}</T>
            <T size={22} weight="800">{shownEx?.ex.exercise.name ?? 'All sets done'}</T>
            <Muted>{shownEx ? `Set ${shownEx.set.setNumber} of ${shownEx.ex.sets.length}` : label}</Muted>
            {shownEx ? <Row style={{gap:6, flexWrap:'wrap'}}>
              <View style={{backgroundColor:c.primarySoft,paddingHorizontal:9,paddingVertical:5,borderRadius:12}}><T size={11} weight="800" color={c.primary}>{draftOf(shownEx.ex,shownEx.set,drafts,targets).target} {unitFor(shownEx.ex.exercise).unit.toUpperCase()}</T></View>
              {shownEx.ex.exercise.weighted && draftOf(shownEx.ex,shownEx.set,drafts,targets).targetWeight != null ? <View style={{backgroundColor:c.primarySoft,paddingHorizontal:9,paddingVertical:5,borderRadius:12}}><T size={11} weight="800" color={c.primary}>{draftOf(shownEx.ex,shownEx.set,drafts,targets).targetWeight} KG</T></View> : null}
            </Row> : null}
          </View>
          <ForgeArt size={98}/>
        </Row>
        {guide ? <Row style={{backgroundColor:c.soft,borderRadius:12,padding:10}}><Ionicons name="timer-outline" size={22} color={c.primary}/><T size={10} color={c.muted} weight="800" style={{flex:1}}>{label}</T><T size={23} weight="800" color={c.primary}>{clock(left)}</T>{guide.kind === "rest" ? <Button title="+15s" variant="secondary" style={{minHeight:36,paddingHorizontal:9}} onPress={()=>setGuide(g=>g?.kind === "rest"?{...g,durationSec:g.durationSec+15}:g)}/> : null}</Row> : null}
        {phase === 'work' && !left ? <Muted>Time is up. Enter your actual results, then complete the set.</Muted> : null}
      </Card> : null}

      {!log ? (
        <View style={{ alignItems: 'center', gap: 14, paddingTop: 8 }}>
          <Float active={!!guide && !paused}>
            <Flip flipKey={phase}>
              <Ring phase={phase} fill={phase === 'done' ? 100 : phase === 'idle' ? 0 : fill} plain={prefs.powerSave} size={ringSize}>
                <T size={13} weight="800" color={tint}>{label}</T>
                <T size={62} weight="800">{guide ? clock(left) : phase === 'done' ? `${setsDone}/${setsTotal}` : <Elapsed since={session.startedAt} />}</T>
                <Muted>{phase === 'work' ? `of ${clock(guide!.durationSec)} set` : phase === 'rest' ? 'Breathe and recover' : phase === 'idle' ? (isAuto ? 'Workout time' : 'Total time') : 'Great work'}</Muted>
              </Ring>
            </Flip>
          </Float>
          {shownEx ? (
            <View style={{ alignItems: 'center', gap: 4 }}>
              {phase === 'rest' ? <Muted>UP NEXT</Muted> : null}
              <T size={22} weight="800" center>{shownEx.ex.exercise.name}</T>
              <Muted>
                Set {shownEx.set.setNumber} of {shownEx.ex.sets.length} · {draftOf(shownEx.ex, shownEx.set, drafts, targets).target} {unitFor(shownEx.ex.exercise).unit}
                {shownEx.ex.exercise.weighted && draftOf(shownEx.ex, shownEx.set, drafts, targets).targetWeight != null ? ` · ${draftOf(shownEx.ex, shownEx.set, drafts, targets).targetWeight} kg target` : ''}
              </Muted>
              <Button title="How to" variant="ghost" icon="help-circle-outline" onPress={() => setHowto(shownEx.ex.exercise)} />
            </View>
          ) : null}
          {paused ? <Muted>Workout time <Elapsed since={session.startedAt} /></Muted> : null}
        </View>
      ) : (
        ([...(shownEx ? [shownEx.ex] : []), ...session.exercises.filter(ex => ex.exercise.id !== shownEx?.ex.exercise.id)].filter(ex => showOtherExercises || !shownEx || ex.exercise.id === shownEx.ex.exercise.id)).map((ex) => {
          const r = range(ex.exercise);
          return (
            <Card key={ex.exercise.id}>
              <Row>
                <T size={16} weight="800" style={{ flex: 1 }}>{ex.exercise.id === shownEx?.ex.exercise.id ? 'Set log' : ex.exercise.name}</T>
                <IconButton name="help" label={`How to ${ex.exercise.name}`} onPress={() => setHowto(ex.exercise)} />
              </Row>
              <Row style={{ gap: 5 }}>
                <Muted size={10} style={{ width: 22 }}>SET</Muted>
                <Muted size={10} style={{ flex: 1, textAlign: 'center' }}>TGT {r.unit.toUpperCase()}</Muted>
                <Muted size={10} style={{ flex: 1, textAlign: 'center' }}>ACT {r.unit.toUpperCase()}</Muted>
                {ex.exercise.weighted ? <>
                  <Muted size={10} style={{ flex: 1, textAlign: 'center' }}>TGT KG</Muted>
                  <Muted size={10} style={{ flex: 1, textAlign: 'center' }}>ACT KG</Muted>
                </> : null}
                <View style={{ width: 36 }}/>
              </Row>
              {ex.sets.map((s) => {
                const d = draftOf(ex, s, drafts, targets);
                const name = `${ex.exercise.name} · Set ${s.setNumber}`;
                const isCurrent = s.id === activeSetId;
                const fields: DialField[] = [
                  { ...r, label: `${name} target`, value: d.target, disabled: true, onChange: () => {} },
                  { ...r, label: `${name} actual`, value: d.reps, disabled: s.completed, allowClear: true, onChange: n => saveField(ex, s, 'reps', n) },
                  ...(ex.exercise.weighted ? [
                    { label: `${name} target weight`, unit: 'kg' as const, value: d.targetWeight, disabled: true, onChange: () => {} },
                    { label: `${name} actual weight`, unit: 'kg' as const, value: d.weight, min: 0, max: 300, step: 2.5, disabled: s.completed, allowClear: true as const, onChange: (n: number | null) => saveField(ex, s, 'weight', n) },
                  ] : []),
                ];
                return (
                  <View key={s.id} style={{ borderWidth: isCurrent ? 1 : 0, borderTopWidth: 1, borderColor: isCurrent ? c.primary : c.line, paddingVertical: 4, backgroundColor: isCurrent ? c.primarySoft : c.surface, borderRadius: 10 }}>
                    <DialRow captions={false}
                      leading={<T weight="800" color={isCurrent ? c.primary : c.ink} style={{ width: 22, textAlign: 'center' }}>{s.setNumber}</T>}
                      fields={fields}
                      trailing={<View style={{ width: 36, alignItems: 'center' }}>
                        {s.completed || isCurrent ? <IconButton name="checkmark" label={s.completed ? `Undo ${name}` : `Complete ${name}`} active={s.completed} onPress={() => void (s.completed ? undoSet(s) : completeSet(ex, s))} /> : null}
                      </View>}
                    />
                  </View>
                );
              })}
              <Muted size={11}>Set 1 copies actuals to untouched sets. Confirm each set separately.</Muted>
              {!isAuto ? <Button title="Add set" icon="add" variant="ghost" onPress={() => void addSet(ex)} /> : null}
            </Card>
          );
        })
      )}
      {log && shownEx && session.exercises.length > 1 ? <Button title={showOtherExercises ? 'Hide other exercises' : 'View all exercises'} variant="secondary" icon={showOtherExercises ? 'chevron-up' : 'list'} onPress={() => setShowOtherExercises(v=>!v)}/> : null}
      <HowTo exercise={howto} onClose={() => setHowto(null)} />
    </Screen>
  );
}
