import { useId } from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Rect, Stop, Path } from 'react-native-svg';
import { useColors } from '../lib/prefs';

/** Original lightweight 3D-inspired equipment illustration, with no external assets. */
export function ForgeArt({ size = 124, rings = false }: { size?: number; rings?: boolean }) {
  const c = useColors();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const metal = 'metal' + id, plate = 'plate' + id;
  return <Svg width={size} height={size * .82} viewBox="0 0 150 123" accessible={false}>
    <Defs>
      <LinearGradient id={metal} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#A7B8A8"/><Stop offset=".45" stopColor="#4D6053"/><Stop offset="1" stopColor="#15251C"/></LinearGradient>
      <LinearGradient id={plate} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={c.primary}/><Stop offset=".55" stopColor={c.primary}/><Stop offset="1" stopColor={c.soft}/></LinearGradient>
    </Defs>
    {rings ? [33, 47, 61].map(r => <Circle key={r} cx={99} cy={58} r={r} stroke={c.primary} opacity={.18} strokeWidth={.8} fill="none"/>) : null}
    <Ellipse cx={80} cy={107} rx={55} ry={7} fill="#000000" opacity={.23}/>
    <G rotation={-28} originX={75} originY={61}>
      <Rect x={32} y={54} width={90} height={15} rx={5} fill={'url(#'+metal+')'} stroke="#87988B" strokeWidth={.6}/>
      {Array.from({length: 9}, (_,i) => <Path key={i} d={'M '+(46+i*6)+' 55 l 4 13'} stroke="#A4B0A6" strokeWidth={.9} opacity={.5}/>)}
      {[{x:31, dir:-1}, {x:118, dir:1}].map(({x, dir}) => <G key={x}>
        <Ellipse cx={x-dir*8} cy={61} rx={15} ry={28} fill="#22372A" stroke={c.primary} strokeWidth={1.4}/>
        <Rect x={Math.min(x, x-dir*8)} y={33} width={8} height={56} fill={'url(#'+plate+')'}/>
        <Ellipse cx={x} cy={61} rx={15} ry={28} fill={'url(#'+plate+')'} stroke={c.primary} strokeWidth={1}/>
        <Ellipse cx={x} cy={61} rx={10.4} ry={22} fill="#25382B" stroke="#9DAE9F" strokeWidth={.8}/>
        <Ellipse cx={x} cy={61} rx={5.5} ry={12} fill="#142219" stroke={c.primary} strokeWidth={1}/>
      </G>)}
    </G>
  </Svg>;
}
