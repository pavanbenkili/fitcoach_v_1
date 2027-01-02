'use client';
import { useId } from 'react';
export function ForgeArt({className=''}:{className?:string}){
  const id=useId().replace(/[^a-zA-Z0-9]/g,'');
  return <svg className={className} viewBox="0 0 150 123" aria-hidden="true">
    <defs><linearGradient id={id+'m'} x2="0" y2="1"><stop stopColor="#a7b8a8"/><stop offset=".5" stopColor="#4d6053"/><stop offset="1" stopColor="#15251c"/></linearGradient><linearGradient id={id+'p'} x2="1" y2="1"><stop stopColor="rgb(var(--primary))"/><stop offset="1" stopColor="rgb(var(--soft))"/></linearGradient></defs>
    {[33,47,61].map(r=><circle key={r} cx="99" cy="58" r={r} fill="none" stroke="rgb(var(--primary))" opacity=".18"/>)}
    <ellipse cx="80" cy="107" rx="55" ry="7" fill="#000" opacity=".19"/>
    <g transform="rotate(-28 75 61)">
      <rect x="32" y="54" width="90" height="15" rx="5" fill={'url(#'+id+'m)'} stroke="#87988b" strokeWidth=".7"/>
      {Array.from({length:9},(_,i)=><path key={i} d={`M ${46+i*6} 55 l 4 13`} stroke="#a4b0a6" opacity=".5"/>)}
      {[{x:31,d:-1},{x:118,d:1}].map(({x,d})=><g key={x}><ellipse cx={x-d*8} cy="61" rx="15" ry="28" fill="#22372a" stroke="rgb(var(--primary))"/><rect x={Math.min(x,x-d*8)} y="33" width="8" height="56" fill={'url(#'+id+'p)'}/><ellipse cx={x} cy="61" rx="15" ry="28" fill={'url(#'+id+'p)'} stroke="rgb(var(--primary))"/><ellipse cx={x} cy="61" rx="10.4" ry="22" fill="#25382b" stroke="#9dae9f"/><ellipse cx={x} cy="61" rx="5.5" ry="12" fill="#142219" stroke="rgb(var(--primary))"/></g>)}
    </g>
  </svg>
}
