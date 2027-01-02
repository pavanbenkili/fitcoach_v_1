import { MonthlyReport } from '../components/MonthlyReport';
import { View } from 'react-native';
import { Button, Card, Loading, Muted, Notice, ProgressBar, Row, Screen, Stat, T } from '../components/ui';
import { formatDate, formatKg, tzOffset } from '../lib/format';
import { useFetch } from '../lib/hooks';
import { useColors } from '../lib/prefs';
import type { HistoryItem, ProgressSummary } from '../lib/types';
import type { Nav } from '../nav';

export function ProgressScreen({ navigation, as }: { navigation: Nav; as?: string }) {
  const c = useColors();
  const progress = useFetch<ProgressSummary>(`/progress/summary?tz=${tzOffset()}`, as);
  const history = useFetch<HistoryItem[]>('/workouts?limit=100', as);
  const p = progress.data;
  if (!p && progress.loading) return <Loading />;
  const reload = () => {
    void progress.reload();
    void history.reload();
  };
  if (!p) return <Screen><Notice>{progress.error}</Notice><Button title="Try again" onPress={reload} /></Screen>;
  if (!p.totals.workouts) {
    return (
      <Screen onRefresh={reload}>
        <T size={20} weight="800">Nothing to chart yet</T>
        <Muted>Finish your first workout and your volume, rest times and records will show up here.</Muted>
      </Screen>
    );
  }
  const weeks = p.weekly.slice(-8);
  const most = Math.max(1, ...weeks.map((w) => w.volume));
  const exercises = (p.charts?.byExercise ?? []).slice(0, 6);
  const topVolume = Math.max(1, ...exercises.map((e) => e.volume));

  return (
    <Screen onRefresh={reload}>
      <Muted>Your training, in numbers</Muted>
      {history.data ? <MonthlyReport history={history.data} as={as}/> : history.error ? <Notice>{history.error}</Notice> : <Muted>Loading workout history…</Muted>}
      <T size={16} weight="800">All-time totals</T>
      <Row style={{ flexWrap: 'wrap' }}>
        <Stat label="Workouts" value={p.totals.workouts} />
        <Stat label="Week streak" value={p.weekStreak} />
        <Stat label="Total lifted" value={formatKg(p.totals.volume)} />
        <Stat label="Average rest" value={p.totals.avgRestSeconds ? `${p.totals.avgRestSeconds}s` : '-'} />
      </Row>


      <Card>
        <T weight="800">Weekly volume</T>
        <Row style={{ alignItems: 'flex-end', height: 150, gap: 6 }}>
          {weeks.map((w) => (
            <View key={w.weekStart} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <Muted size={10}>{w.workouts || ''}</Muted>
              <View style={{ width: '100%', height: Math.max(3, ((w.volume) / most) * 105), borderRadius: 6, backgroundColor: c.primary }} />
              <Muted size={9} lines={1}>{w.label}</Muted>
            </View>
          ))}
        </Row>
      </Card>

      {exercises.length ? (
        <Card>
          <T weight="800">Top exercises</T>
          {exercises.map((e) => (
            <View key={e.exerciseId} style={{ gap: 3 }}>
              <Row>
                <T lines={1} style={{ flex: 1 }}>{e.name}</T>
                <Muted>{e.sets} sets · best {e.bestWeight} kg</Muted>
              </Row>
              <ProgressBar value={(e.volume / topVolume) * 100} />
            </View>
          ))}
        </Card>
      ) : null}

      {p.insights.length ? (
        <Card>
          <T weight="800">What we noticed</T>
          {p.insights.map((i, n) => <T key={n} color={i.type === 'warn' ? c.danger : c.ink}>• {i.text}</T>)}
        </Card>
      ) : null}

      {p.records.length ? (
        <Card>
          <T weight="800">Personal bests</T>
          {p.records.map((r) => (
            <Row key={r.exerciseId}>
              <View style={{ flex: 1 }}>
                <T lines={1}>{r.name}</T>
                <Muted>{r.weight} kg × {r.reps} · {formatDate(r.date)}</Muted>
              </View>
              <T weight="800">{Math.round(r.e1rm)} kg</T>
            </Row>
          ))}
        </Card>
      ) : null}

      <Card>
        <T weight="800">Recent workouts</T>
        {history.error ? <Notice>{history.error}</Notice> : null}
        {(history.data ?? []).slice(0, 10).map((h) => (
          <Button key={h.id} variant="secondary" title={`${h.name} · ${formatDate(h.completedAt)} · ${h.setsDone}/${h.setsTotal}`} disabled={!!as} onPress={() => navigation.navigate('Workout', { id: h.id })} />
        ))}
      </Card>
    </Screen>
  );
}
