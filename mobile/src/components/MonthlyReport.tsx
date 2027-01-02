import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { api } from '../lib/api';
import { formatDate, unitFor } from '../lib/format';
import { exerciseReports, monthPeriod, monthVisits, type ExerciseReport, type Period, type Visit } from '../lib/report';
import { useColors } from '../lib/prefs';
import type { HistoryItem, Session } from '../lib/types';
import { DelayedLiftLoader } from './ApiLoader';
import { Button, Card, IconButton, Muted, Notice, Row, T } from './ui';

const num = (n: number | null) => n == null ? '—' : Number(n.toFixed(1)).toLocaleString();
const change = (a: number | null, b: number | null) => a == null || b == null ? 'No comparison' : `${a - b > 0 ? '+' : ''}${num(a - b)}`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function MonthlyReport({ history, as }: { history: HistoryItem[]; as?: string }) {
  const c = useColors();
  const [offset, setOffset] = useState(0);
  const [showExercises, setShowExercises] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const period = useMemo(() => monthPeriod(offset), [offset]);
  const relevant = useMemo(() => history.filter(h => Date.parse(h.completedAt) >= +period.previous && Date.parse(h.completedAt) < +period.end), [history, period]);
  useEffect(() => {
    let cancelled = false;
    setSessions(null);
    setError(null);
    (async () => {
      try {
        const rows: Session[] = [];
        // Bound parallelism; avoid flashing a modal for every report detail request.
        for (let i = 0; i < relevant.length; i += 5) {
          if (cancelled) return;
          rows.push(...await Promise.all(relevant.slice(i, i + 5).map(h => api<Session>(`/workouts/${h.id}`, { as, silent: true }))));
        }
        if (!cancelled) setSessions(rows);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => { cancelled = true; };
  }, [relevant, as, retry]);

  const reports = useMemo(() => exerciseReports(sessions ?? []), [sessions]);
  const selected = reports.find(r => r.exercise.id === picked) ?? reports[0];
  const oldest = history.at(-1);
  const truncated = history.length >= 100 && oldest && Date.parse(oldest.completedAt) >= +period.previous;
  return <View style={{ gap: 14 }}>
    <T size={24} weight="800">Monthly report</T>
    <Card style={{padding:7}}><Row>
      <IconButton name="chevron-back" label="Previous month" onPress={() => setOffset(v => Math.max(-23, v - 1))}/>
      <View style={{ flex: 1, alignItems: 'center' }}>
        <T weight="800">{period.label}{offset === 0 ? ' to date' : ''}</T>
        <Muted>vs {period.previousLabel}</Muted>
      </View>
      {offset < 0 ? <IconButton name="chevron-forward" label="Next month" onPress={() => setOffset(v => Math.min(0, v + 1))}/> : <View style={{ width: 40 }}/>}
    </Row></Card>
    {truncated ? <Notice tone="info">Report covers the latest 100 workouts; earlier workouts may be missing.</Notice> : null}
    {error ? <><Notice>{error}</Notice><Button title="Retry report" onPress={() => setRetry(x => x + 1)} variant="secondary" /></> : !sessions ? <View style={{ padding: 20 }}><DelayedLiftLoader label="Preparing monthly report…"/></View> : !reports.length ? <Muted>No completed exercise sets in these months.</Muted> : <>
      <Row style={{ gap: 8 }}>
        <Card style={{ flex: 1, padding: 12, gap:5 }}>
          <Muted>Workouts</Muted>
          <T size={24} weight="800">{sessions.filter(s => Date.parse(s.completedAt ?? '') >= +period.start).length}</T>
          <T size={11} weight="700" color={c.primary}>vs {sessions.filter(s => Date.parse(s.completedAt ?? '') < +period.start).length} last month</T>
        </Card>
        <Card style={{ flex: 1, padding: 12, gap:5 }}>
          <Muted>Completed sets</Muted>
          <T size={24} weight="800">{reports.reduce((n, r) => n + monthVisits(r, period).now.sets, 0)}</T>
          <T size={11} weight="700" color={c.primary}>vs {reports.reduce((n, r) => n + monthVisits(r, period).before.sets, 0)} last month</T>
        </Card>
      </Row>
      <Row><T size={16} weight="800" style={{flex:1}}>Exercise report</T><Button variant="ghost" title={showExercises ? "Hide list" : "All exercises"} onPress={() => setShowExercises(v=>!v)} style={{minHeight:35,paddingHorizontal:0}}/></Row>
      {showExercises ? reports.map(r => {
        const { now, before } = monthVisits(r, period);
        const active = selected?.exercise.id === r.exercise.id;
        const metric = r.exercise.weighted ? 'kg average' : unitFor(r.exercise).unit + ' average';
        return <Pressable key={r.exercise.id} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => { setPicked(r.exercise.id); setShowExercises(false); }}
          style={{ borderWidth: 1, borderColor: active ? c.primary : c.line, backgroundColor: active ? c.primarySoft : c.surface, padding: 10, borderRadius: 12, gap: 3 }}>
          <Row><T weight="700" style={{ flex: 1 }}>{r.exercise.name}</T><T weight="800" color={c.primary}>{num(r.exercise.weighted ? now.avgWeight : now.avgResult)} {metric}</T></Row>
          <Muted>{now.sets} sets vs {before.sets} · previous {num(r.exercise.weighted ? before.avgWeight : before.avgResult)} {metric}</Muted>
        </Pressable>;
      }) : null}
      {selected ? <Detail key={selected.exercise.id} report={selected} period={period}/> : null}
    </>}
  </View>;
}

function Detail({ report, period }: { report: ExerciseReport; period: Period }) {
  const c = useColors();
  const [metric, setMetric] = useState<'weight' | 'result' | 'sets'>(report.exercise.weighted ? 'weight' : 'result');
  const [showSets, setShowSets] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const { current, previous, now, before } = monthVisits(report, period);
  const { unit, factor } = unitFor(report.exercise);
  const visits = [...previous, ...current];
  const weighted = report.exercise.weighted;
  const values = (v: Visit) => metric === 'weight' ? v.avgWeight : metric === 'sets' ? v.sets.length : v.avgResult;
  const metricLabel = metric === 'weight' ? 'Average working weight' : metric === 'sets' ? 'Completed sets' : `Average actual (${unit})`;
  const value = metric === 'weight' ? now.avgWeight : metric === 'sets' ? now.sets : now.avgResult;
  const previousValue = metric === 'weight' ? before.avgWeight : metric === 'sets' ? before.sets : before.avgResult;
  const suffix = metric === 'weight' ? 'kg' : metric === 'sets' ? 'sets' : unit;
  const individualVisits = visits.flatMap(v => v.sets.map(s => ({...v, id:s.id, sets:[s],avgWeight:s.actualWeightKg,avgResult:s.actualReps==null?null:s.actualReps/factor})));
  return <View style={{gap:14}}>
    <Card style={{gap:10}}>
      <T size={17} weight="800">{report.exercise.name}</T>
      <Row><T size={30} weight="800" style={{flex:1,fontVariant:['tabular-nums']}}>{num(value)} {suffix}</T>
        <View style={{backgroundColor:c.primarySoft,borderRadius:14,paddingHorizontal:8,paddingVertical:6}}><T size={11} weight="800" color={c.primary}>{change(value,previousValue)}{previousValue==null||value==null?'':' '+suffix}</T></View>
      </Row>
      <Muted>{metricLabel}</Muted>
      <Row style={{gap:5,flexWrap:'wrap'}}>
        {(weighted?['weight','result','sets'] as const:['result','sets'] as const).map(m=><Pressable key={m} accessibilityRole="button" accessibilityState={{selected:m===metric}} onPress={()=>setMetric(m)} style={{backgroundColor:m===metric?c.primary:c.soft,padding:9,borderRadius:10}}><T size={12} weight="700" color={m===metric?c.onPrimary:c.ink}>{m==='weight'?'Avg kg':m==='result'?`Avg ${unit}`:'Sets'}</T></Pressable>)}
      </Row>
      <Trend visits={visits} period={period} metric={values} bars={metric==='sets'}/>
    </Card>
    <Card style={{gap:12}}>
      <Row><T weight="800" style={{flex:1}}>Completed sets</T><T size={12} color={c.primary} weight="800">{change(now.sets,before.sets)} sets</T></Row>
      {[{label:period.previousLabel,n:before.sets,color:c.accent},{label:period.label,n:now.sets,color:c.primary}].map(row=><Row key={row.label}><Muted size={11} style={{width:62}}>{row.label}</Muted><View style={{height:23,flex:1,borderRadius:8,backgroundColor:c.soft,overflow:'hidden'}}><View style={{height:'100%',width:`${100*row.n/Math.max(1,now.sets,before.sets)}%`,backgroundColor:row.color,borderRadius:8}}/></View><T size={12} weight="800" style={{width:32,textAlign:'right'}}>{row.n}</T></Row>)}
    </Card>
    <Button variant="secondary" icon={showDetail?'chevron-up':'stats-chart'} title={showDetail?'Hide exercise details':'View exercise report'} onPress={()=>setShowDetail(v=>!v)}/>
    {showDetail?<Card style={{gap:12}}>
      <T size={16} weight="800">Monthly comparison</T>
      <Row style={{gap:4}}><Muted style={{flex:1}}>Metric</Muted><Muted size={11} style={{width:68,textAlign:'right'}}>{period.previousLabel}</Muted><Muted size={11} style={{width:68,textAlign:'right'}}>{period.label}</Muted><Muted size={11} style={{width:55,textAlign:'right'}}>Change</Muted></Row>
      {([
        ['Sets',now.sets,before.sets],
        [`Avg ${unit}`,now.avgResult,before.avgResult],
        ...(weighted?[['Avg kg',now.avgWeight,before.avgWeight] as const]:[]),
        ...(weighted&&report.exercise.metric==='reps'?[['Volume kg',now.volume,before.volume] as const]:[]),
      ] as const).map(([label,a,b])=><Row key={label} style={{gap:4,borderTopWidth:1,borderColor:c.line,paddingTop:8}}>
        <T size={12} weight="700" style={{flex:1}}>{label}</T>
        <T size={12} style={{width:68,textAlign:'right'}}>{num(b)}</T>
        <T size={12} weight="800" style={{width:68,textAlign:'right'}}>{num(a)}</T>
        <T size={11} color={c.primary} weight="700" style={{width:55,textAlign:'right'}}>{a==null||b==null?'—':change(a,b)}</T>
      </Row>)}
      <T weight="700">Completed sets by workout</T><Trend visits={visits} period={period} metric={v=>v.sets.length} bars/>
      <Button variant="secondary" title={showSets?'Hide set-by-set detail':'See every completed set'} onPress={()=>setShowSets(v=>!v)}/>
      {showSets?<><T weight="700">Individual set actual ({unit})</T><Trend visits={individualVisits} period={period} metric={v=>v.avgResult} bars={false} individual/>
        {weighted?<><T weight="700">Individual set weight (kg)</T><Trend visits={individualVisits} period={period} metric={v=>v.avgWeight} bars={false} individual/></>:null}
        {[...visits].reverse().map(v=><View key={v.id} style={{gap:7,padding:10,borderRadius:12,backgroundColor:c.soft}}>
          <Row><T weight="800" style={{flex:1}}>{formatDate(v.at)}</T><Muted size={11}>{v.sets.length} sets{weighted?` · avg ${num(v.avgWeight)} kg`:''}</Muted></Row>
          <Row style={{gap:3}}>{['SET',`TGT ${unit.toUpperCase()}`,`ACT ${unit.toUpperCase()}`,...(weighted?['TGT KG','ACT KG']:[])].map(h=><Muted key={h} size={9} style={{flex:1,textAlign:'center'}}>{h}</Muted>)}</Row>
          {v.sets.map(s=><Row key={s.id} style={{gap:3,borderTopWidth:1,borderColor:c.line,paddingTop:7}}>{[s.setNumber,s.targetReps/factor,s.actualReps==null?null:s.actualReps/factor,...(weighted?[s.targetWeightKg,s.actualWeightKg]:[])].map((n,i)=><T key={i} center size={12} style={{flex:1}} weight={i===2||i===4?'800':'400'}>{num(n)}</T>)}</Row>)}
        </View>)}
      </>:null}
    </Card>:null}
  </View>;
}

function Trend({ visits, period, metric, bars, individual = false }: { visits: Visit[]; period: Period; metric: (v: Visit) => number | null; bars: boolean; individual?: boolean }) {
  const c = useColors();
  const [focused, setFocused] = useState<string | null>(null);
  const {width: windowWidth} = useWindowDimensions();
  const data = visits.map(v => ({ ...v, value: metric(v) }));
  const valid = data.filter(v => v.value != null);
  if (!valid.length) return <Muted>No recorded values for this metric.</Muted>;
  const width = Math.max(240, windowWidth - 64, data.length * (individual ? 55 : 30) + 38);
  const height = 154;
  const pad = 36, top = 12, base = 120;
  const max = Math.max(1, ...valid.map(v => v.value!));
  const upper = Math.ceil(max / (max > 100 ? 20 : max > 20 ? 5 : 1)) * (max > 100 ? 20 : max > 20 ? 5 : 1);
  const x = (i: number) => pad + (data.length === 1 ? (width - pad - 20) / 2 : i * (width - pad - 18) / (data.length - 1));
  const y = (v: number) => base - v / upper * (base - top);
  const prev = (at: string) => Date.parse(at) < +period.start;
  const color = (at: string) => prev(at) ? c.accent : c.primary;
  const focus = data.find(v => v.id === focused) ?? valid.at(-1)!;
  const boundary = data.findIndex(v => !prev(v.at));
  return <View style={{ gap: 6 }}>
    <Row><T size={12} color={c.accent}>● {period.previousLabel}</T><T size={12} color={c.primary}>● {period.label}</T><View style={{ flex: 1 }}/><T size={12} weight="800">{shortDate(focus.at)}{individual ? ` #${focus.sets[0].setNumber}` : ''}: {num(focus.value)}</T></Row>
    <ScrollView horizontal showsHorizontalScrollIndicator={data.length > 6}>
      <Svg width={width} height={height} accessibilityLabel="Workout trend chart">
        {[0, upper / 2, upper].map(tick => <Line key={`grid-${tick}`} x1={pad - 3} x2={width - 8} y1={y(tick)} y2={y(tick)} stroke={c.line} strokeDasharray={[4, 4]}/>)}
        {[0, upper / 2, upper].map(tick => <SvgText key={`label-${tick}`} x={pad - 8} y={y(tick) + 4} fontSize={10} textAnchor="end" fill={c.muted}>{num(tick)}</SvgText>)}
        {boundary > 0 ? <Line x1={(x(boundary-1)+x(boundary))/2} x2={(x(boundary-1)+x(boundary))/2} y1={top} y2={base} stroke={c.muted} strokeDasharray={[3,4]}/> : null}
        {!bars ? data.map((v,i) => i > 0 && v.value != null && data[i-1].value != null ? <Line key={`segment-${i}`} x1={x(i-1)} y1={y(data[i-1].value!)} x2={x(i)} y2={y(v.value)} stroke={color(v.at)} strokeWidth={2.5} strokeLinecap="round"/> : null) : null}
        {data.map((v, i) => v.value == null ? null : bars
          ? <Rect key={v.id} x={x(i) - 9} y={y(v.value)} width={18} height={Math.max(2, base - y(v.value))} rx={4} fill={color(v.at)} onPress={() => setFocused(v.id)}/>
          : <Circle key={v.id} cx={x(i)} cy={y(v.value)} r={focus.id === v.id ? 6 : 4} fill={color(v.at)} stroke={c.surface} strokeWidth={1.5} onPress={() => setFocused(v.id)}/>)}
        {data.map((v, i) => i % (individual ? 1 : Math.max(1, Math.ceil(data.length / 8))) === 0 || i === data.length - 1 ? <SvgText key={`date-${v.id}`} x={x(i)} y={140} fontSize={9} fill={c.muted} textAnchor="middle">{shortDate(v.at)}{individual ? ` #${v.sets[0].setNumber}` : ''}</SvgText> : null)}
      </Svg>
    </ScrollView>
    <Muted size={11}>{individual ? 'One point per completed set.' : 'One point or bar per workout.'} Tap for a value; scroll for more dates.</Muted>
  </View>;
}
