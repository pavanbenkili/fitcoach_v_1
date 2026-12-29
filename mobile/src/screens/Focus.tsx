import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { DialRow } from '../components/Dial';
import { Flip, Float } from '../components/motion';
import { PHASE_COLOR, Ring } from '../components/Ring';
import { TimerChoice } from '../components/TimerChoice';
import { Button, Card, Chip, Chips, IconButton, Loading, Muted, Notice, Row, Screen, T } from '../components/ui';
import { api } from '../lib/api';
import { clock, localWeekday, unitFor, WEEKDAYS_LONG } from '../lib/format';
import { buzz, usePrefs } from '../lib/prefs';
import { currentSet, livePhase, statusOf, useNowTick, useTraineeControls, useTrainees, type Row as Person } from '../lib/trainer';
import type { Exercise, Session, SessionExercise, Trainee, WorkoutMode } from '../lib/types';
import type { Nav } from '../nav';

type Props = { route: { params: { id: string } }; navigation: Nav };

/** One user at a time, full screen: the trainer runs their workout from here. */
export function FocusScreen({ route, navigation }: Props) {
  const { rows, err, load, touch, change } = useTrainees();
  const [shown, setShown] = useState(route.params.id);
  if (!rows) return err ? <Screen><Notice>{err}</Notice></Screen> : <Loading />;
  const trainee = rows.find((r) => r.id === shown) ?? rows[0];
  if (!trainee) return <Screen><Notice tone="info">No users yet.</Notice></Screen>;
  return (
    // A new key per user, so nothing from one user carries over to the next.
    <Live
      key={trainee.id}
      rows={rows}
      trainee={trainee}
      loadError={err}
      onShow={setShown}
      onExit={() => navigation.goBack()}
      onChanged={(next) => change(trainee.id, next)}
      onSending={touch}
      onStale={() => void load()}
    />
  );
}

function Live({
  rows,
  trainee,
  loadError,
  onShow,
  onExit,
  onChanged,
  onSending,
  onStale,
}: {
  rows: Person[];
  trainee: Person;
  loadError: string | null;
  onShow: (id: string) => void;
  onExit: () => void;
  onChanged: (next: Trainee | null) => void;
  onSending: () => void;
  onStale: () => void;
}) {
  const { s, busy, err, send, act } = useTraineeControls({ trainee, onChanged, onSending, onStale });
  const { prefs } = usePrefs();
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState<WorkoutMode>('auto');
  const [dayId, setDayId] = useState<string | null>(null);
  const [ending, setEnding] = useState<'menu' | 'discard' | null>(null);
  const now = useNowTick(250);
  const day = trainee.days.find((d) => d.id === dayId) ?? trainee.days.find((d) => d.weekday === localWeekday()) ?? trainee.days[0];

  // Once the workout is finished or cancelled, go back to the trainer page.
  const had = useRef(!!s);
  useEffect(() => {
    if (had.current && !s) onExit();
    had.current = !!s;
  }, [s, onExit]);

  const running = !!s?.trainerRun;
  const timed = s?.mode === 'auto';
  const hit = s ? currentSet(s) : null;
  const live = s ? livePhase(s, trainee.receivedAt, now) : null;

  useEffect(() => {
    if (running && live && !s?.timer?.paused && s?.timer && live.left === 0) buzz([0, 200, 100, 200]);
  }, [running, live?.left === 0]);

  const main = !s || !live
    ? null
    : !running
      ? { title: 'Take control', icon: 'hand-left' as const, onPress: () => void act('take') }
      : live.phase === 'work' && hit
        ? { title: 'Done set', icon: 'checkmark' as const, onPress: () => void act('doneSet', { setId: hit.set.id }) }
        : live.phase === 'rest' && live.left > 0
          ? { title: 'Skip rest', icon: 'play-skip-forward' as const, onPress: () => void act('skipRest') }
          : hit && !timed
            ? { title: 'Done set', icon: 'checkmark' as const, onPress: () => void act('doneSet', { setId: hit.set.id }) }
            : hit
              ? { title: 'Start set', icon: 'play' as const, onPress: () => void act('startSet', { setId: hit.set.id }) }
              : { title: 'Finish workout', icon: 'flag' as const, onPress: () => void act('finish') };

  const footer = ending === 'discard' ? (
    <>
      <T weight="800">Delete this workout?</T>
      <Button title="Delete" variant="danger" onPress={() => { setEnding(null); void act('discard'); }} />
      <Button title="Go back" variant="ghost" onPress={() => setEnding(null)} />
    </>
  ) : ending === 'menu' ? (
    <>
      <Button title="Finish workout" disabled={busy || !s?.totals.setsDone} onPress={() => { setEnding(null); void act('finish'); }} />
      <Button title="Cancel workout" variant="danger" onPress={() => setEnding('discard')} />
      <Button title="Keep training" variant="ghost" onPress={() => setEnding(null)} />
    </>
  ) : main ? (
    <>
      <Button title={main.title} icon={main.icon} busy={busy} onPress={main.onPress} />
      {running && s?.timer ? (
        <Button title={s.timer.paused ? 'Resume timer' : 'Pause timer'} icon={s.timer.paused ? 'play' : 'pause'} variant="secondary" disabled={busy} onPress={() => void act(s.timer!.paused ? 'resume' : 'pause')} />
      ) : null}
    </>
  ) : trainee.hasProfile && day ? (
    <Button title="Start workout" icon="play" busy={busy} onPress={() => void act('start', { planDayId: day.id, mode })} />
  ) : undefined;

  return (
    <Screen edges={['bottom']} footer={footer}>
      <Chips>
        {rows.map((r) => <Chip key={r.id} label={r.name.split(' ')[0]} selected={r.id === trainee.id} onPress={() => onShow(r.id)} />)}
      </Chips>
      <Row>
        <View style={{ flex: 1 }}>
          <T size={20} weight="800" lines={1}>{trainee.name}</T>
          <Muted>{statusOf(s)}{s ? (timed ? ' · With timer' : ' · No timer') : ''}</Muted>
        </View>
        {running ? <IconButton name="ellipsis-horizontal" label="Finish or cancel workout" onPress={() => setEnding('menu')} /> : null}
      </Row>
      {err || loadError ? <Notice>{err ?? loadError}</Notice> : null}

      {s && live ? (
        <View style={{ alignItems: 'center', gap: 10 }}>
          {!running ? <Notice tone="info">Training on their own. Take control to make changes.</Notice> : null}
          <Float active={!!s.timer && !s.timer.paused}>
            <Flip flipKey={live.phase}>
              <Ring phase={live.phase} fill={live.phase === 'done' ? 100 : s.timer ? live.fill : 0} plain={prefs.powerSave} size={Math.min(width - 72, 280)}>
                <T size={13} weight="800" color={PHASE_COLOR[live.phase]}>{live.label}</T>
                <T size={54} weight="800">{s.timer ? clock(live.left) : live.phase === 'done' ? `${s.totals.setsDone}/${s.totals.setsTotal}` : clock(live.total)}</T>
                <Muted>Workout {clock(live.total)}</Muted>
              </Ring>
            </Flip>
          </Float>
          {hit ? (
            <>
              {live.phase === 'rest' ? <Muted>UP NEXT</Muted> : null}
              <T size={22} weight="800" center>{hit.ex.exercise.name}</T>
              <Muted>Set {hit.set.setNumber} of {hit.ex.sets.length}</Muted>
            </>
          ) : null}
        </View>
      ) : !trainee.hasProfile ? (
        <Notice tone="info">{trainee.name} has not finished their setup.</Notice>
      ) : !day ? (
        <Notice tone="info">No plan yet. Go back and open Schedule to make one.</Notice>
      ) : (
        <>
          {trainee.days.map((d) => (
            <Card key={d.id}>
              <Chip label={`${WEEKDAYS_LONG[d.weekday]} · ${d.name}`} selected={d.id === day.id} onPress={() => setDayId(d.id)} />
            </Card>
          ))}
          <TimerChoice mode={mode} onChange={setMode} />
        </>
      )}

      {s && running ? <Sets session={s} traineeId={trainee.id} send={send} act={act} workingId={hit?.set.id} /> : null}
    </Screen>
  );
}

/** Every exercise and set, editable while the workout runs. */
function Sets({
  session,
  traineeId,
  send,
  act,
  workingId,
}: {
  session: Session;
  traineeId: string;
  send: ReturnType<typeof useTraineeControls>['send'];
  act: ReturnType<typeof useTraineeControls>['act'];
  workingId?: string;
}) {
  const [list, setList] = useState<Exercise[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const base = `/workouts/${session.id}`;
  const timed = session.mode === 'auto';
  const used = new Set(session.exercises.map((e) => e.exercise.id));

  const fields = (ex: SessionExercise, s: SessionExercise['sets'][number]) => {
    const { factor, unit } = unitFor(ex.exercise);
    const range = { unit, min: unit === 'reps' ? 1 : 5, max: unit === 'sec' ? 300 : unit === 'min' ? 45 : 50, step: unit === 'reps' ? 1 : 5 };
    const name = `${ex.exercise.name} set ${s.setNumber}`;
    const set = (body: Record<string, unknown>) => send(`${base}/sets/${s.id}`, 'PATCH', body);
    return [
      // Until the set is done, "done" follows the target.
      { ...range, label: `Target, ${name}`, caption: 'Target', value: Math.round(s.targetReps / factor), onChange: (v: number) => set({ targetReps: v * factor, ...(s.completed ? {} : { actualReps: v * factor }) }) },
      ...(ex.exercise.weighted
        ? [{ label: `Weight, ${name}`, caption: 'Kg', unit: 'kg' as const, value: s.actualWeightKg ?? s.targetWeightKg, min: 0, max: 300, step: 2.5, onChange: (v: number) => set({ actualWeightKg: v }) }]
        : []),
      { ...range, label: `Done, ${name}`, caption: 'Done', value: Math.round((s.actualReps ?? s.targetReps) / factor), onChange: (v: number) => set({ actualReps: v * factor }) },
    ];
  };

  return (
    <>
      {session.exercises.map((ex) => (
        <Card key={ex.exercise.id}>
          <T size={17} weight="800">{ex.exercise.name}</T>
          {timed ? (
            <DialRow fields={[{ label: `Rest for ${ex.exercise.name}`, caption: 'Rest', unit: 'sec', value: ex.restSeconds, min: 0, max: 600, step: 5, onChange: (restSeconds) => send(`${base}/exercises/${ex.exercise.id}/rest`, 'PATCH', { restSeconds }) }]} />
          ) : null}
          {ex.sets.map((s) => {
            const name = `${ex.exercise.name} set ${s.setNumber}`;
            const tick = s.completed || s.id === workingId || !timed;
            return (
              <View key={s.id} style={{ gap: 4 }}>
                <DialRow
                  leading={<T weight="800" style={{ width: 18, marginBottom: 20 }}>{s.setNumber}</T>}
                  fields={fields(ex, s)}
                  trailing={
                    <View style={{ marginBottom: 10 }}>
                      <IconButton
                        name={tick ? 'checkmark' : 'play'}
                        label={s.completed ? `Undo ${name}` : tick ? `Complete ${name}` : `Move to ${name}`}
                        active={s.completed}
                        onPress={() => {
                          if (s.completed) send(`${base}/sets/${s.id}`, 'PATCH', { completed: false });
                          else void act(tick ? 'doneSet' : 'startSet', { setId: s.id });
                        }}
                      />
                    </View>
                  }
                />
                {ex.sets.length > 1 ? <Button title={`Remove set ${s.setNumber}`} variant="ghost" onPress={() => send(`${base}/sets/${s.id}`, 'DELETE')} /> : null}
              </View>
            );
          })}
          <Button title="Add set" icon="add" variant="secondary" onPress={() => send(`${base}/exercises/${ex.exercise.id}/sets`, 'POST')} />
        </Card>
      ))}
      {err ? <Notice>{err}</Notice> : null}
      {list ? (
        <Card>
          <T weight="700">Choose an exercise</T>
          {list.filter((e) => !used.has(e.id)).slice(0, 60).map((e) => (
            <Button key={e.id} title={e.name} variant="secondary" onPress={() => { send(`${base}/exercises/${e.id}`, 'POST'); setList(null); }} />
          ))}
          <Button title="Cancel" variant="ghost" onPress={() => setList(null)} />
        </Card>
      ) : (
        <Button title="Add exercise to this workout" icon="add" variant="ghost" onPress={() => void api<Exercise[]>('/exercises', { as: traineeId }).then(setList).catch((e) => setErr(e.message))} />
      )}
    </>
  );
}
