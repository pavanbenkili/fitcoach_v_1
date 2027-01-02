import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { ForgeArt } from '../components/ForgeArt';
import { Button, Card, Loading, Muted, Notice, Row, Screen, Stat, T } from '../components/ui';
import { useAuth } from '../lib/auth';
import { formatKg, localWeekday, prescription, tzOffset, WEEKDAYS_LONG } from '../lib/format';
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
  const day = t?.today;
  const active = t?.activeSession;
  const canTrain = !me?.trainingNow;
  const heroTitle = active?.name ?? (t?.hasPlan ? day?.name ?? 'Rest day' : 'Set up your plan');
  const plan = () => (navigation as any).navigate('Plan');
  const start = () => active ? navigation.navigate('Workout', { id: active.id }) : day ? navigation.navigate('Start',{dayId:day.id}) : t?.next ? navigation.navigate('Start',{dayId:t.next.id}) : plan();
  return <Screen onRefresh={() => { void today.reload(); void progress.reload(); }}>
    <View style={{gap: 4}}>
      <T size={27} weight="800">{active ? 'Keep it going.' : 'Ready to train?'}</T>
      <Muted>{active ? 'Your workout is in progress.' : day ? 'Your next workout is ready.' : `Hi, ${me?.user.name.split(' ')[0] ?? 'athlete'}`}</Muted>
    </View>
    {today.error ? <Notice>{today.error}</Notice> : null}
    {me?.trainingNow && me.trainer ? <Notice tone="info">{me.trainer.name} is running your workout. View only.</Notice> : null}
    {t ? <Card style={{backgroundColor: c.primarySoft, borderColor: c.line, padding: 16, overflow: 'hidden', gap: 14}}>
      <Row style={{alignItems:'center'}}>
        <View style={{flex: 1, gap: 5}}>
          <T size={10} color={c.primary} weight="800">{active ? 'IN PROGRESS' : day ? 'TODAY / '+(day.focus || 'WORKOUT').toUpperCase() : t.hasPlan ? 'RECOVERY' : 'YOUR TRAINING'}</T>
          <T size={24} weight="800">{heroTitle}</T>
          <Muted>{day ? `${day.exercises.length} exercises · ${day.estMinutes} min` : t.next ? `Next: ${WEEKDAYS_LONG[t.next.weekday]}` : 'Make a plan that works for you.'}</Muted>
        </View>
        <ForgeArt size={124} rings />
      </Row>
      {active || canTrain ? <Button title={active ? 'Continue workout' : day ? 'Review & start' : t.hasPlan && t.next ? 'Train anyway' : 'Open plan'} icon={active || day || t.next ? 'play' : 'calendar'} onPress={start} /> : null}
    </Card> : null}
    {p ? <>
      <Row><T size={16} weight="800" style={{flex:1}}>This week</T><Button title="View plan" variant="ghost" style={{minHeight:32,paddingHorizontal:0}} onPress={plan}/></Row>
      <Card>
        <Row style={{justifyContent:'space-between',gap: 2}}>
          {p.thisWeek.days.map(d => <View key={d.date} style={{alignItems:'center', gap:7, flex:1}}>
            <Muted size={10} weight="700">{d.label.slice(0,1).toUpperCase()}</Muted>
            <View style={{width:30,height:30,borderRadius:15,alignItems:'center',justifyContent:'center',backgroundColor:d.done?c.primary:c.soft,borderWidth:d.isToday?2:0,borderColor:c.primary}}>
              <Ionicons name={d.done?'checkmark':d.planned?'ellipse':'remove'} size={d.planned&&!d.done?9:15} color={d.done?c.onPrimary:d.isToday?c.primary:c.muted}/>
            </View>
          </View>)}
        </Row>
      </Card>
      <Row style={{gap: 10}}>
        <Card style={{flex:1}}><Row><Muted style={{flex:1}}>Workouts</Muted><Ionicons name="stats-chart" size={17} color={c.primary}/></Row><T size={25} weight="800">{p.thisWeek.done} / {p.thisWeek.target}</T><Muted size={11}>this week</Muted></Card>
        <Card style={{flex:1}}><Row><Muted style={{flex:1}}>Streak</Muted><Ionicons name="flame" size={17} color={c.primary}/></Row><T size={25} weight="800">{p.weekStreak} {p.weekStreak===1?'week':'weeks'}</T><Muted size={11}>weekly streak</Muted></Card>
      </Row>
    </> : progress.error ? <Notice>{progress.error}</Notice> : null}
    {t?.next ? <>
      <T size={16} weight="800">Up next</T>
      <Card><Row><View style={{width:46,height:46,borderRadius:12,backgroundColor:c.primarySoft,alignItems:'center',justifyContent:'center'}}><Ionicons name="barbell" size={25} color={c.primary}/></View><View style={{flex:1}}><T weight="800">{t.next.name}</T><Muted>{WEEKDAYS_LONG[t.next.weekday]} · {t.next.focus}</Muted></View><Ionicons name="chevron-forward" size={18} color={c.muted} onPress={plan}/></Row></Card>
    </> : null}
    {day ? <Card><T weight="800">Today's exercises</T>{day.exercises.map(pe => <Row key={pe.id}><T lines={2} style={{flex:1}}>{pe.exercise.name}</T><Muted>{prescription(pe, pe.exercise)}</Muted></Row>)}</Card> : null}
    {p ? <><T size={16} weight="800">Training totals</T><Row style={{flexWrap:'wrap'}}><Stat label="Workouts" value={p.totals.workouts}/><Stat label="Lifted" value={formatKg(p.totals.volume)}/><Stat label="Average rest" value={p.totals.avgRestSeconds ? `${p.totals.avgRestSeconds}s` : '—'}/></Row>{p.insights[0] ? <Card><Muted>{p.insights[0].text}</Muted></Card> : null}</> : null}
  </Screen>;
}
