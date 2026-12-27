import { type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { useColors } from '../lib/prefs';

export type Phase = 'work' | 'rest' | 'idle' | 'done';
/** Green = working, blue = resting. */
export const PHASE_COLOR: Record<Phase, string> = { work: '#34d399', rest: '#38bdf8', idle: '#a1a1aa', done: '#34d399' };

const VB = 320;
const C = VB / 2;
const R = 132;
const LENGTH = 2 * Math.PI * R;

/** The big workout timer. `plain` (power saving) draws just two circles. */
export function Ring({ phase, fill, plain, size, children }: { phase: Phase; fill: number; plain: boolean; size: number; children: ReactNode }) {
  const color = PHASE_COLOR[phase];
  const { soft, line } = useColors();
  const pct = Math.min(100, Math.max(0, fill)) / 100;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${VB} ${VB}`} style={{ position: 'absolute' }}>
        {!plain ? <Circle cx={C} cy={C} r={R + 20} stroke={color} strokeOpacity={0.18} strokeWidth={4} fill="none" /> : null}
        {!plain
          ? Array.from({ length: 60 }, (_, i) => {
              const a = (i / 60) * 2 * Math.PI - Math.PI / 2;
              const r2 = i % 5 === 0 ? 98 : 103;
              return <Line key={i} x1={C + 110 * Math.cos(a)} y1={C + 110 * Math.sin(a)} x2={C + r2 * Math.cos(a)} y2={C + r2 * Math.sin(a)} stroke={i / 60 <= pct && pct > 0 ? color : line} strokeWidth={2} />;
            })
          : null}
        {!plain ? <Circle cx={C} cy={C + 9} r={R} stroke="#000" strokeOpacity={0.22} strokeWidth={20} fill="none" /> : null}
        <Circle cx={C} cy={C} r={R} stroke={soft} strokeWidth={18} fill="none" />
        {pct > 0 ? (
          <Circle cx={C} cy={C} r={R} stroke={color} strokeWidth={18} fill="none" strokeLinecap={plain ? 'butt' : 'round'} strokeDasharray={[pct * LENGTH, LENGTH]} rotation={-90} origin={`${C}, ${C}`} />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}
