import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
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
  return <Card style={{ gap: 12 }}>
    <T size={20} weight="800">Monthly report</T>
    <Row>
      <IconButton name="chevron-back" label="Previous month" onPress={() => setOffset(v => Math.max(-23, v - 1))}/>
      <View style={{ flex: 1, alignItems: 'center' }}>
        <T weight="800">{period.label}{offset === 0 ? ' to date' : ''}</T>
        <Muted>vs {period.previousLabel}</Muted>
      </View>
      {offset < 0 ? <IconButton name="chevron-forward" label="Next month" onPress={() => setOffset(v => Math.min(0, v + 1))}/> : <View style={{ width: 40 }}/>}
    </Row>
    {truncated ? <Notice tone="info">Report covers the latest 100 workouts; earlier workouts may be missing.</Notice> : null}
    {error ? <><Notice>{error}</Notice><Button title="Retry report" onPress={() => setRetry(x => x + 1)} variant="secondary" /></> : !sessions ? <View style={{ padding: 20 }}><DelayedLiftLoader label="Preparing monthly report…"/></View> : !reports.length ? <Muted>No completed exercise sets in these months.</Muted> : <>
      <Row style={{ gap: 8 }}>
        <View style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: c.soft }}>
          <Muted>Workouts</Muted>
          <T size={24} weight="800">{sessions.filter(s => Date.parse(s.completedAt ?? '') >= +period.start).length}</T>
          <Muted>Last month: {sessions.filter(s => Date.parse(s.completedAt ?? '') < +period.start).length}</Muted>
        </View>
        <View style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: c.soft }}>
          <Muted>Completed sets</Muted>
          <T size={24} weight="800">{reports.reduce((n, r) => n + monthVisits(r, period).now.sets, 0)}</T>
          <Muted>Last month: {reports.reduce((n, r) => n + monthVisits(r, period).before.sets, 0)}</Muted>
        </View>
      </Row>
      <T weight="800">Exercise comparison</T>
      <Muted>Tap any exercise to view its trends and set-by-set history.</Muted>
      {reports.map(r => {
        const { now, before } = monthVisits(r, period);
        const active = selected?.exercise.id === r.exercise.id;
        const metric = r.exercise.weighted ? 'kg average' : unitFor(r.exercise).unit + ' average';
        return <Pressable key={r.exercise.id} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => setPicked(r.exercise.id)}
          style={{ borderWidth: 1, borderColor: active ? c.primary : c.line, backgroundColor: active ? c.primarySoft : c.surface, padding: 10, borderRadius: 12, gap: 3 }}>
          <Row><T weight="700" style={{ flex: 1 }}>{r.exercise.name}</T><T weight="800" color={c.primary}>{num(r.exercise.weighted ? now.avgWeight : now.avgResult)} {metric}</T></Row>
          <Muted>{now.sets} sets vs {before.sets} · previous {num(r.exercise.weighted ? before.avgWeight : before.avgResult)} {metric}</Muted>
        </Pressable>;
      })}
      {selected ? <Detail key={selected.exercise.id} report={selected} period={period}/> : null}
    </>}
  </Card>;
}

function Detail({ report, period }: { report: ExerciseReport; period: Period }) {
  const c = useColors();
  const [metric, setMetric] = useState<'weight' | 'result' | 'sets'> (report.exercise.weighted ? 'weight' : 'result');
  const [showSets, setShowSets] = useState(false);
  const { current, previous, now, before } = monthVisits(report, period);
  const { unit, factor } = unitFor(report.exercise);
  const visits = [...previous, ...current];
  const weighted = report.exercise.weighted;
  const values = (v: Visit) => metric === 'weight' ? v.avgWeight : metric === 'sets' ? v.sets.length : v.avgResult;
  const metricLabel = metric === 'weight' ? 'Average weight (kg)' : metric === 'sets' ? 'Completed sets' : `Average actual (${unit})`;
  return <View style={{ gap: 12, paddingTop: 10, borderTopWidth: 1, borderColor: c.line }}>
    <T size={18} weight="800">{report.exercise.name}</T>
    <View style={{ gap: 7 }}>
      <Row><Muted style={{ flex: 1 }}>Metric</Muted><Muted style={{ width: 62, textAlign: 'right' }}>{period.previousLabel}</Muted><Muted style={{ width: 62, textAlign: 'right' }}>{period.label}</Muted><Muted style={{ width: 70, textAlign: 'right' }}>Change</Muted></Row>
      {([
        ['Sets', now.sets, before.sets],
        [`Avg ${unit}`, now.avgResult, before.avgResult],
        ...(weighted ? [['Avg kg', now.avgWeight, before.avgWeight] as const] : []),
        ...(weighted && report.exercise.metric === 'reps' ? [['Volume kg', now.volume, before.volume] as const] : []),
      ] as const).map(([label, a, b]) => <Row key={label} style={{ gap: 4 }}>
        <T size={12} weight="700" style={{ flex: 1 }}>{label}</T>
        <T size={12} style={{ width: 62, textAlign: 'right' }}>{num(b)}</T>
        <T size={12} weight="800" style={{ width: 62, textAlign: 'right' }}>{num(a)}</T>
        <T size={12} color={c.primary} weight="700" style={{ width: 70, textAlign: 'right' }}>{a == null || b == null ? '—' : change(a, b)}</T>
      </Row>)}
    </View>
    <Row style={{ gap: 5, flexWrap: 'wrap' }}>
      {(weighted ? ['weight', 'result', 'sets'] as const : ['result', 'sets'] as const).map(m => <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: m === metric }} onPress={() => setMetric(m)} style={{ backgroundColor: m === metric ? c.primary : c.soft, padding: 10, borderRadius: 10 }}>
        <T size={12} weight="700" color={m === metric ? c.onPrimary : c.ink}>{m === 'weight' ? 'Avg kg' : m === 'result' ? `Avg ${unit}` : 'Sets'}</T>
      </Pressable>)}
    </Row>
    <T weight="700">{metricLabel} by workout</T>
    <Trend visits={visits} period={period} metric={values} bars={metric === 'sets'} />
    {metric !== 'sets' ? <><T weight="700">Completed sets by workout</T><Trend visits={visits} period={period} metric={v => v.sets.length} bars/></> : null}
    <Button variant="secondary" title={showSets ? 'Hide set-by-set detail' : 'See every completed set'} onPress={() => setShowSets(v => !v)}/>
    {showSets ? <>
      <T weight="700">Individual set {weighted ? 'weight (kg)' : `actual (${unit})`}</T>
      <Trend visits={visits.flatMap(v => v.sets.map(s => ({ ...v, id: s.id, sets: [s], avgWeight: s.actualWeightKg, avgResult: s.actualReps == null ? null : s.actualReps / factor })))} period={period}
        metric={v => weighted ? v.avgWeight : v.avgResult} bars={false} individual/>
    </> : null}
    {showSets ? [...visits].reverse().map(v => <View key={v.id} style={{ gap: 5, padding: 10, borderRadius: 12, backgroundColor: c.soft }}>
      <Row><T weight="800" style={{ flex: 1 }}>{formatDate(v.at)}</T><Muted>{v.sets.length} sets{weighted ? ` · avg ${num(v.avgWeight)} kg` : ''}</Muted></Row>
      {v.sets.map(s => <Row key={s.id}>
        <T size={12} style={{ flex: 1 }}>Set {s.setNumber}</T>
        <Muted size={12}>Target {num(s.targetReps / factor)}</Muted>
        <T size={12} weight="700">{num(s.actualReps == null ? null : s.actualReps / factor)} {unit}{weighted ? ` × ${num(s.actualWeightKg)} kg` : ''}</T>
      </Row>)}
    </View>) : null}
  </View>;
}

function Trend({ visits, period, metric, bars, individual = false }: { visits: Visit[]; period: Period; metric: (v: Visit) => number | null; bars: boolean; individual?: boolean }) {
  const c = useColors();
  const [focused, setFocused] = useState<string | null>(null);
  const data = visits.map(v => ({ ...v, value: metric(v) }));
  const valid = data.filter(v => v.value != null);
  if (!valid.length) return <Muted>No recorded values for this metric.</Muted>;
  const width = Math.max(280, data.length * (individual ? 63 : 52) + 38);
  const height = 154;
  const pad = 36, top = 12, base = 120;
  const max = Math.max(1, ...valid.map(v => v.value!));
  const upper = Math.ceil(max / (max > 100 ? 20 : max > 20 ? 5 : 1)) * (max > 100 ? 20 : max > 20 ? 5 : 1);
  const x = (i: number) => pad + (data.length === 1 ? (width - pad - 20) / 2 : i * (width - pad - 18) / (data.length - 1));
  const y = (v: number) => base - v / upper * (base - top);
  const prev = (at: string) => Date.parse(at) < +period.start;
  const color = (at: string) => prev(at) ? c.muted : c.primary;
  const focus = data.find(v => v.id === focused) ?? valid.at(-1)!;
  const path = data.reduce<{ d: string; started: boolean }>((acc, item, i) => item.value == null ? { ...acc, started: false } : { d: acc.d + ` ${acc.started ? 'L' : 'M'} ${x(i)} ${y(item.value)}`, started: true }, { d: '', started: false }).d;
  return <View style={{ gap: 6 }}>
    <Row><T size={12} color={c.muted}>● {period.previousLabel}</T><T size={12} color={c.primary}>● {period.label}</T><View style={{ flex: 1 }}/><T size={12} weight="800">{shortDate(focus.at)}{individual ? ` #${focus.sets[0].setNumber}` : ''}: {num(focus.value)}</T></Row>
    <ScrollView horizontal showsHorizontalScrollIndicator={data.length > 6}>
      <Svg width={width} height={height} accessibilityLabel="Workout trend chart">
        {[0, upper / 2, upper].map(tick => <Line key={`grid-${tick}`} x1={pad - 3} x2={width - 8} y1={y(tick)} y2={y(tick)} stroke={c.line} strokeDasharray={[4, 4]}/>)}
        {[0, upper / 2, upper].map(tick => <SvgText key={`label-${tick}`} x={pad - 8} y={y(tick) + 4} fontSize={10} textAnchor="end" fill={c.muted}>{num(tick)}</SvgText>)}
        {!bars ? <Path d={path} stroke={c.primary} strokeWidth={2.5} fill="none" strokeLinejoin="round"/> : null}
        {data.map((v, i) => v.value == null ? null : bars
          ? <Rect key={v.id} x={x(i) - 9} y={y(v.value)} width={18} height={Math.max(2, base - y(v.value))} rx={4} fill={color(v.at)} onPress={() => setFocused(v.id)}/>
          : <Circle key={v.id} cx={x(i)} cy={y(v.value)} r={focus.id === v.id ? 6 : 4} fill={color(v.at)} stroke={c.surface} strokeWidth={1.5} onPress={() => setFocused(v.id)}/>)}
        {data.map((v, i) => <SvgText key={`date-${v.id}`} x={x(i)} y={140} fontSize={9} fill={c.muted} textAnchor="middle">{shortDate(v.at)}{individual ? ` #${v.sets[0].setNumber}` : ''}</SvgText>)}
      </Svg>
    </ScrollView>
    <Muted size={11}>{individual ? 'One point per completed set.' : 'One point or bar per workout.'} Tap for a value; scroll for more dates.</Muted>
  </View>;
}
