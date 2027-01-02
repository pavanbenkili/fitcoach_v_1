import { useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, PanResponder, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { tap, usePrefs } from '../lib/prefs';

export type Unit = 'reps' | 'sets' | 'sec' | 'min' | 'kg';
const PRESETS: Record<Unit, number[]> = {
  sets: [1, 2, 3, 4, 5], reps: [5, 8, 10, 12, 15, 20, 25],
  sec: [30, 60, 90, 120], min: [10, 20, 30, 45], kg: [5, 10, 15, 20, 30, 40, 50, 60],
};
type Base = { label: string; caption?: string; value: number | null; unit: Unit; min?: number; max?: number; step?: number; disabled?: boolean };
export type DialField = Base & ({ allowClear: true; onChange: (n: number | null) => void } | { allowClear?: false; onChange: (n: number) => void });

/** Small number cells; the editor lives in a modal so opening it never moves the row. */
export function DialRow({ fields, leading, trailing, captions = true }: { fields: DialField[]; leading?: ReactNode; trailing?: ReactNode; captions?: boolean }) {
  const { colors: c } = usePrefs();
  const [open, setOpen] = useState<number | null>(null);
  const active = open != null && !fields[open]?.disabled ? fields[open] : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      {leading}
      {fields.map((f, i) => (
        <View key={f.caption ?? f.label} style={{ flex: 1, minWidth: 0, gap: 3 }}>
          {captions && f.caption ? <Text numberOfLines={1} style={{ color: c.muted, fontSize: 10, textAlign: 'center', fontWeight: '700' }}>{f.caption.toUpperCase()}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityLabel={`${f.label}: ${f.value ?? 'empty'} ${f.unit}`} disabled={f.disabled} onPress={() => { tap(); setOpen(i); }}
            style={{ height: 44, borderRadius: 9, borderWidth: f.disabled ? 0 : 1, borderColor: c.line, backgroundColor: f.disabled ? 'transparent' : c.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: f.disabled ? c.muted : c.ink, fontSize: 16, fontWeight: f.disabled ? '500' : '800', fontVariant: ['tabular-nums'] }}>{f.value ?? '—'}</Text>
          </Pressable>
        </View>
      ))}
      {trailing}
      {active ? <Picker key={open} field={active} onClose={() => setOpen(null)} /> : null}
    </View>
  );
}

function Picker({ field, onClose }: { field: DialField; onClose: () => void }) {
  const { colors: c, prefs, set } = usePrefs();
  const { width, height } = useWindowDimensions();
  const safe = useSafeAreaInsets();
  const { label, value, unit, min = 1, max = 50, step = 1 } = field;
  const [raw, setRaw] = useState(value == null ? '' : String(value));
  const committed = useRef(false);
  const picker = prefs.pickerStyle;
  const right = picker === 'right';
  const bottom = picker === 'bottom';
  const parsed = raw.trim() === '' ? null : Number(raw);
  const valid = parsed != null && Number.isFinite(parsed) && parsed >= min && parsed <= max && (unit === 'kg' || Number.isInteger(parsed));
  const clamp = (n: number) => Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
  const choose = (n: number) => { tap(); setRaw(String(clamp(n))); };
  const nudge = (dir: number) => choose(parsed == null || !Number.isFinite(parsed) ? min : parsed + dir);
  const commit = (selected: number | null) => {
    if (committed.current || (selected === null && !field.allowClear)) return;
    committed.current = true;
    tap();
    onClose();
    if (selected !== null) field.onChange(selected);
    else if (field.allowClear) field.onChange(null);
  };
  const save = () => {
    if (valid && parsed != null) commit(parsed);
    else if (parsed === null && field.allowClear) commit(null);
  };
  const panelWidth = Math.min(bottom ? width : right ? Math.max(250, width * .72) : width - 32, 420);
  const arcWidth = Math.min(panelWidth - 32, right ? 174 : bottom ? 190 : 212);
  const presets = PRESETS[unit].filter(n => n >= min && n <= max);
  const smallButton = (title: string, onPress: () => void, selected = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={{ minHeight: 42, minWidth: 42, paddingHorizontal: 10, borderRadius: 10, backgroundColor: selected ? c.primary : c.soft, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: selected ? c.onPrimary : c.ink, fontWeight: '800', fontSize: 16 }}>{title}</Text>
    </Pressable>
  );
  return (
    <Modal transparent visible animationType={prefs.powerSave ? 'none' : bottom ? 'slide' : 'fade'} onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={{ flex: 1, justifyContent: bottom ? 'flex-end' : 'center', alignItems: right ? 'flex-end' : 'center' }}>
          <Pressable accessibilityLabel="Cancel picker" onPress={onClose} style={{ position: 'absolute', top: 0, bottom: 0, right: 0, left: 0, backgroundColor: '#00000099' }} />
          <View accessibilityViewIsModal style={{ width: panelWidth, maxHeight: height - safe.top - safe.bottom - 24, backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 24, borderTopRightRadius: right ? 0 : 24, borderBottomRightRadius: right || bottom ? 0 : 24, borderBottomLeftRadius: bottom ? 0 : 24, padding: 16, paddingBottom: bottom ? Math.max(16, safe.bottom) : 16, gap: 12, elevation: 12 }}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: c.ink, fontWeight: '800', fontSize: 19 }}>{label}</Text>
                  <Text style={{ color: c.muted, fontSize: 12 }}>Choose {unit} · {min}–{max}</Text>
                </View>
                {smallButton('✕', onClose)}
              </View>
              <View style={{ alignItems: 'center', justifyContent: 'center', flexDirection: right ? 'row-reverse' : 'column' }}>
                <ArcPicker mode={picker} size={arcWidth} ratio={valid && parsed != null && max > min ? (parsed - min) / (max - min) : 0}
                  onPick={ratio => choose(ratio >= 1 ? max : min + Math.round(ratio * (max - min) / step) * step)} />
                <View style={{ position: right ? 'relative' : 'absolute', top: right ? undefined : bottom ? arcWidth * .24 : arcWidth * .32, alignItems: 'center', width: right ? Math.min(92,panelWidth - arcWidth * .62 - 32) : 105 }}>
                  <TextInput accessibilityLabel={`${label} numeric input`} value={raw} selectTextOnFocus keyboardType={unit === 'kg' ? 'decimal-pad' : 'number-pad'} onChangeText={v => setRaw(v.replace(unit === 'kg' ? /[^0-9.]/g : /[^0-9]/g, '').slice(0, 7))}
                    placeholder="—" placeholderTextColor={c.muted} style={{ color: c.ink, fontSize: 38, fontWeight: '800', width: '100%', textAlign: 'center', padding: 0, fontVariant: ['tabular-nums'] }} />
                  <Text style={{ color: c.muted, fontSize: 10, fontWeight: '700' }}>{unit.toUpperCase()}</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                {smallButton('−', () => nudge(-1))}
                <Text style={{ color:c.muted, fontSize:11, flex:1, textAlign:'center' }}>Tap a preset to save</Text>
                {smallButton('+', () => nudge(1))}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
                {presets.map(n => <View key={n}>{smallButton(String(n), () => commit(n), parsed === n)}</View>)}
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable accessibilityRole="button" onPress={() => { tap(); setRaw(''); }} style={{ flex: 1, padding: 13, backgroundColor: c.soft, borderRadius: 14, alignItems: 'center' }}><Text style={{ color: c.ink, fontWeight: '700' }}>Clear</Text></Pressable>
                <Pressable accessibilityRole="button" disabled={!valid && !(field.allowClear && parsed === null)} onPress={save} style={{ flex: 2, padding: 13, borderRadius: 14, backgroundColor: c.primary, opacity: valid || (field.allowClear && parsed === null) ? 1 : 0.4, alignItems: 'center' }}><Text style={{ color: c.onPrimary, fontWeight: '800' }}>Done</Text></Pressable>
              </View>
              <View style={{ flexDirection: 'row', gap: 4, justifyContent: 'center' }}>
                {(['right', 'bottom', 'center'] as const).map(mode => <Pressable key={mode} accessibilityRole="button" accessibilityState={{ selected: picker === mode }} onPress={() => set({ pickerStyle: mode })} style={{ flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8, backgroundColor: picker === mode ? c.primarySoft : c.surface }}><Text style={{ color: picker === mode ? c.primary : c.muted, fontSize: 11, fontWeight: '700' }}>{mode === 'right' ? 'Right arc' : mode === 'bottom' ? 'Bottom' : 'Center'}</Text></Pressable>)}
              </View>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ArcPicker({ mode, size, ratio, onPick }: { mode: 'right' | 'bottom' | 'center'; size: number; ratio: number; onPick: (r: number) => void }) {
  const { colors: c } = usePrefs();
  // Semicircle opens toward the controls; the center variant uses a 300° dial.
  const full = mode === 'center';
  const vertical = mode === 'right';
  const w = vertical ? size * 0.62 : size;
  const h = full || vertical ? size : size * 0.62;
  const r = size * 0.42;
  const cx = vertical ? w - 14 : w / 2;
  const cy = full || vertical ? h / 2 : h - 14;
  const start = full ? 120 : vertical ? 90 : 180;
  const sweep = full ? 300 : 180;
  const point = (a: number, radius = r) => ({ x: cx + radius * Math.cos(a * Math.PI / 180), y: cy + radius * Math.sin(a * Math.PI / 180) });
  const arc = (fraction: number) => { const a = point(start); const b = point(start + sweep * fraction); return `M ${a.x} ${a.y} A ${r} ${r} 0 ${sweep * fraction > 180 ? 1 : 0} 1 ${b.x} ${b.y}`; };
  const live = useRef({ cx, cy, start, sweep, onPick });
  live.current = { cx, cy, start, sweep, onPick };
  const responder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: e => update(e.nativeEvent.locationX, e.nativeEvent.locationY),
    onPanResponderMove: e => update(e.nativeEvent.locationX, e.nativeEvent.locationY),
  })).current;
  function update(x: number, y: number) {
    const s = live.current;
    const a = (Math.atan2(y - s.cy, x - s.cx) * 180 / Math.PI - s.start + 720) % 360;
    const rel = a <= s.sweep ? a : a > (360 + s.sweep) / 2 ? 0 : s.sweep;
    s.onPick(rel / s.sweep);
  }
  const knob = point(start + sweep * ratio);
  return <View {...responder.panHandlers} style={{ width: w, height: h }}>
    <View pointerEvents="none">
      <Svg width={w} height={h}>
        <Path d={arc(1)} fill="none" stroke={c.line} strokeWidth={10} strokeLinecap="round"/>
        
        {ratio > 0 ? <Path d={arc(ratio)} fill="none" stroke={c.primary} strokeWidth={10} strokeLinecap="round"/> : null}
        <Circle cx={knob.x} cy={knob.y} r={6} fill={c.primary} stroke={c.surface} strokeWidth={2}/>
      </Svg>
    </View>
  </View>;
}
