import { View } from 'react-native';
import { Button, Card, Loading, Muted, Notice, ProgressBar, Row, Screen, Stat, T } from '../components/ui';
import { useAuth } from '../lib/auth';
import { formatKg, greeting, localWeekday, prescription, tzOffset, WEEKDAYS_LONG } from '../lib/format';
import { useFetch } from '../lib/hooks';
import { useColors } from '../lib/prefs';
import type { ProgressSummary, TodayInfo } from '../lib/types';
import type { Nav } from '../nav';

export function HomeScreen({ navigation }: { navigation: Nav }) {
  const c = useColors();
  const { me } = useAuth();
  const today = useFetch<TodayInfo>(`/plans/today?weekday=${localWeekday()}`);
  const progress = useFetch<ProgressSummary>(`/progress/summary?tz=${tzOffset()}`);
  const t = today.data;
  const p = progress.data;
  if (!t && today.loading) return <Loading />;

  return (
    <Screen refreshing={false} onRefresh={() => { void today.reload(); void progress.reload(); }}>
      <T size={26} weight="800">{greeting()}, {me?.user.name.split(' ')[0]}</T>
      {today.error ? <Notice>{today.error}</Notice> : null}
      {me?.trainingNow && me.trainer ? <Notice tone="info">{me.trainer.name} is running your workout. View only.</Notice> : null}

      {t && !t.hasPlan && (
        <Card>
          <T size={18} weight="700">Set up your plan</T>
          <Button title="Open plan" onPress={() => (navigation as any).navigate('Plan')} />
        </Card>
      )}

      {t?.activeSession && (
        <Card style={{ borderColor: c.primary }}>
          <Muted>In progress</Muted>
          <T size={20} weight="800">{t.activeSession.name}</T>
          <Button title="Continue workout" icon="play" onPress={() => navigation.navigate('Workout', { id: t.activeSession!.id })} />
        </Card>
      )}

      {t?.hasPlan && !t.activeSession && t.today && (
        <Card>
          <Muted>TODAY</Muted>
          <T size={22} weight="800">{t.today.name}</T>
          <Muted>{t.today.focus} · {t.today.estMinutes} min</Muted>
          {t.today.exercises.slice(0, 6).map((pe) => (
            <Row key={pe.id}>
              <T lines={1} style={{ flex: 1 }}>{pe.exercise.name}</T>
              <Muted>{prescription(pe, pe.exercise)}</Muted>
            </Row>
          ))}
          {t.today.exercises.length > 6 ? <Muted>+{t.today.exercises.length - 6} more</Muted> : null}
          {me?.trainingNow ? null : <Button title="Review & start" icon="play" onPress={() => navigation.navigate('Start', { dayId: t.today!.id })} />}
        </Card>
      )}

      {t?.hasPlan && !t.activeSession && !t.today && (
        <Card>
          <T size={20} weight="800">Rest day</T>
          {t.next ? (
            <>
              <Muted>Next: {WEEKDAYS_LONG[t.next.weekday]} · {t.next.name}</Muted>
              {me?.trainingNow ? null : <Button title="Train anyway" variant="secondary" onPress={() => navigation.navigate('Start', { dayId: t.next!.id })} />}
            </>
          ) : null}
        </Card>
      )}

      {p && (
        <>
          <Card>
            <Row>
              <T weight="700" style={{ flex: 1 }}>This week</T>
              <Muted>{p.thisWeek.done}/{p.thisWeek.target}</Muted>
            </Row>
            <ProgressBar value={p.thisWeek.target ? (p.thisWeek.done / p.thisWeek.target) * 100 : 0} />
            <Row style={{ justifyContent: 'space-between', gap: 2 }}>
              {p.thisWeek.days.map((d) => (
                <View key={d.date} style={{ alignItems: 'center', gap: 4 }}>
                  <Muted size={11}>{d.label}</Muted>
                  <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: d.done ? c.primary : d.planned ? c.soft : 'transparent', borderWidth: d.isToday ? 2 : 0, borderColor: c.primary }}>
                    <T size={13} weight="800" color={d.done ? c.onPrimary : c.muted}>{d.done ? '✓' : d.planned ? '●' : '·'}</T>
                  </View>
                </View>
              ))}
            </Row>
          </Card>
          <Row style={{ flexWrap: 'wrap', gap: 10 }}>
            <Stat label="Workouts" value={p.totals.workouts} />
            <Stat label="Week streak" value={p.weekStreak} />
            <Stat label="Lifted" value={formatKg(p.totals.volume)} />
            <Stat label="Avg rest" value={p.totals.avgRestSeconds ? `${p.totals.avgRestSeconds}s` : '-'} />
          </Row>
          {p.insights[0] ? <Card><Muted>{p.insights[0].text}</Muted></Card> : null}
        </>
      )}
    </Screen>
  );
}
