import { useMemo, useRef, useState, type ReactNode } from 'react';
import { PanResponder, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { tap, useColors } from '../lib/prefs';
import { useScrollLock } from './ui';

export type Unit = 'reps' | 'sets' | 'sec' | 'min' | 'kg';

/** One-tap numbers inside the circle. Any other value is picked on the ring. */
const PRESETS: Record<Unit, number[]> = {
  sets: [1, 2, 3, 4],
  reps: [5, 8, 10, 12, 15, 20, 25],
  sec: [30, 60, 90, 120],
  min: [10, 20, 30, 45],
  kg: [5, 10, 15, 20, 30, 40, 50, 60],
};

const SIZE = 280;
const C = SIZE / 2;
const R = 122;
const R_PRESET = 80;
const START = 120; // degrees clockwise from 3 o'clock; the gap is at the bottom
const SWEEP = 300;

function point(deg: number, r: number) {
  const a = (deg * Math.PI) / 180;
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
}
function arc(from: number, to: number) {
  const a = point(from, R);
  const b = point(to, R);
  return `M ${a.x} ${a.y} A ${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
}

export interface DialField {
  /** Spoken and shown above the open circle, e.g. "Weight, set 1". */
  label: string;
  /** Short heading above the closed circle. */
  caption?: string;
  value: number | null;
  onChange: (n: number) => void;
  unit: Unit;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}

/**
 * A row of round inputs. Tapping one opens a large circle under the row, inside the page (no popup).
 * Tap a number to select it, or drag round the ring for any other value.
 */
export function DialRow({ fields, leading, trailing }: { fields: DialField[]; leading?: ReactNode; trailing?: ReactNode }) {
  const c = useColors();
  const [open, setOpen] = useState<number | null>(null);
  const active = open != null && !fields[open]?.disabled ? fields[open] : null;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 }}>
        {leading}
        {fields.map((f, i) => (
          <View key={f.caption ?? f.label} style={{ alignItems: 'center', gap: 2 }}>
            {f.caption ? <Text style={{ color: c.muted, fontSize: 10, fontWeight: '700' }}>{f.caption.toUpperCase()}</Text> : null}
            <Chip field={f} open={open === i} onPress={() => setOpen(open === i ? null : i)} />
          </View>
        ))}
        {trailing}
      </View>
      {active ? <Dial key={open} field={active} onClose={() => setOpen(null)} /> : null}
    </View>
  );
}

const ratioOf = (value: number | null, min: number, max: number) =>
  value == null || max <= min ? 0 : Math.min(1, Math.max(0, (value - min) / (max - min)));

function Chip({ field, open, onPress }: { field: DialField; open: boolean; onPress: () => void }) {
  const c = useColors();
  const { label, value, unit, disabled, min = 1, max = 50 } = field;
  const ratio = ratioOf(value, min, max);
  const length = 2 * Math.PI * 26;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value ?? 'not set'} ${unit}`}
      disabled={disabled}
      onPress={() => {
        tap();
        onPress();
      }}
      style={{ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.45 : 1, backgroundColor: open ? c.primarySoft : c.surface }}
    >
      <Svg width={60} height={60} style={{ position: 'absolute' }}>
        <Circle cx={30} cy={30} r={26} stroke={c.line} strokeWidth={4} fill="none" />
        {ratio > 0 ? (
          <Circle cx={30} cy={30} r={26} stroke={c.primary} strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={[ratio * length, length]} rotation={-90} origin="30, 30" />
        ) : null}
      </Svg>
      <Text style={{ color: c.ink, fontSize: 17, fontWeight: '800' }}>{value ?? '—'}</Text>
      <Text style={{ color: c.muted, fontSize: 9, fontWeight: '700' }}>{unit.toUpperCase()}</Text>
    </Pressable>
  );
}

function Dial({ field, onClose }: { field: DialField; onClose: () => void }) {
  const c = useColors();
  const lockScroll = useScrollLock();
  const { label, value, unit, min = 1, max = 50, step = 1 } = field;
  const [width, setWidth] = useState(0);
  const size = Math.min(SIZE, width);
  const scale = size / SIZE;
  // What the circle shows while dragging; the parent is told once, when the finger lifts.
  const [dragValue, setDragValue] = useState<number | null>(null);
  const shown = dragValue ?? value;
  const ratio = ratioOf(shown, min, max);
  const knob = point(START + SWEEP * ratio, R);

  const clamp = (n: number) => Math.round(Math.min(max, Math.max(min, n)) * 10) / 10;

  // The responder is created once, so it reads the latest props through this ref.
  const live = useRef({ value: value ?? min, last: 0, scale, min, max, step, onChange: field.onChange });
  Object.assign(live.current, { scale, min, max, step, onChange: field.onChange });

  const responder = useMemo(() => {
    const pick = (x: number, y: number, first: boolean) => {
      const s = live.current;
      const deg = (Math.atan2(y - C * s.scale, x - C * s.scale) * 180) / Math.PI;
      let rel = (deg - START + 720) % 360;
      if (rel > SWEEP) rel = rel > (SWEEP + 360) / 2 ? 0 : SWEEP;
      let r = rel / SWEEP;
      // Don't jump across the gap from one end to the other while dragging.
      if (!first && Math.abs(r - s.last) > 0.6) r = s.last > 0.5 ? 1 : 0;
      s.last = r;
      const raw = r >= 1 ? s.max : s.min + Math.round((r * (s.max - s.min)) / s.step) * s.step;
      const next = Math.round(Math.min(s.max, Math.max(s.min, raw)) * 10) / 10;
      if (next !== s.value || first) {
        if (next !== s.value) tap();
        s.value = next;
        setDragValue(next);
      }
    };
    const end = () => {
      lockScroll(false);
      setDragValue(null);
      live.current.onChange(live.current.value);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        lockScroll(true);
        pick(e.nativeEvent.locationX, e.nativeEvent.locationY, true);
      },
      onPanResponderMove: (e) => pick(e.nativeEvent.locationX, e.nativeEvent.locationY, false),
      onPanResponderRelease: end,
      onPanResponderTerminate: end,
    });
  }, [lockScroll]);

  const nudge = (dir: 1 | -1) => {
    const k = ((value ?? min) - min) / step;
    const next = dir > 0 ? Math.floor(k + 1e-9) + 1 : Math.ceil(k - 1e-9) - 1;
    tap();
    live.current.value = clamp(min + next * step);
    field.onChange(live.current.value);
  };

  const presets = PRESETS[unit].filter((n) => n >= min && n <= max);
  const at = (x: number, y: number, w: number) => ({ position: 'absolute' as const, left: x * scale - w / 2, top: y * scale - w / 2, width: w, height: w, borderRadius: w / 2, alignItems: 'center' as const, justifyContent: 'center' as const });

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ alignItems: 'center', gap: 4, paddingVertical: 6 }}>
      <Text style={{ color: c.muted, fontSize: 11, fontWeight: '800' }}>{label.toUpperCase()}</Text>
      {size > 0 ? (
        <View style={{ width: size, height: size }}>
          {/* The drawing takes the touches; everything on top is a normal button. */}
          <View {...responder.panHandlers} style={{ width: size, height: size }}>
            <View pointerEvents="none">
            <Svg width={size} height={size} viewBox={`0 0 ${SIZE} ${SIZE}`}>
              <Circle cx={C} cy={C} r={C - 2} fill={c.surface} stroke={c.line} />
              <Path d={arc(START, START + SWEEP)} stroke={c.soft} strokeWidth={18} strokeLinecap="round" fill="none" />
              {Array.from({ length: 31 }, (_, i) => {
                const deg = START + (SWEEP * i) / 30;
                const a = point(deg, 108);
                const b = point(deg, i % 5 === 0 ? 100 : 104);
                return <Line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={ratio > 0 && i / 30 <= ratio ? c.primary : c.line} strokeWidth={2} />;
              })}
              {ratio > 0 ? <Path d={arc(START, START + SWEEP * ratio)} stroke={c.primary} strokeWidth={18} strokeLinecap="round" fill="none" /> : null}
              <Circle cx={knob.x} cy={knob.y} r={dragValue != null ? 16 : 13} fill={c.surface} stroke={c.primary} strokeWidth={5} />
            </Svg>
            </View>
          </View>

          {presets.map((n, i) => {
            const p = point(-90 + (i * 360) / presets.length, R_PRESET);
            const selected = shown === n;
            return (
              <Pressable
                key={n}
                accessibilityRole="button"
                accessibilityLabel={`${n} ${unit}`}
                accessibilityState={{ selected }}
                hitSlop={4}
                onPress={() => {
                  tap();
                  live.current.value = n;
                  field.onChange(n);
                  onClose();
                }}
                style={[at(p.x, p.y, 38), { backgroundColor: selected ? c.primary : c.soft }]}
              >
                <Text style={{ color: selected ? c.onPrimary : c.ink, fontWeight: '800' }}>{n}</Text>
              </Pressable>
            );
          })}

          <Pressable accessibilityRole="button" accessibilityLabel={`Done, ${shown ?? ''} ${unit}`} onPress={onClose} style={[at(C, C, 78), { backgroundColor: c.bg, borderWidth: 1, borderColor: c.line }]}>
            <Text style={{ color: c.ink, fontSize: 24, fontWeight: '800' }}>{shown ?? '—'}</Text>
            <Text style={{ color: c.primary, fontSize: 10, fontWeight: '800' }}>DONE</Text>
          </Pressable>

          {([-1, 1] as const).map((dir) => (
            <Pressable
              key={dir}
              accessibilityRole="button"
              accessibilityLabel={dir < 0 ? `Decrease ${unit}` : `Increase ${unit}`}
              onPress={() => nudge(dir)}
              style={[at(C + dir * 23, 254, 36), { backgroundColor: c.soft }]}
            >
              <Text style={{ color: c.ink, fontSize: 20, fontWeight: '700' }}>{dir < 0 ? '−' : '+'}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
