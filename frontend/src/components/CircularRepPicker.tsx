'use client';
import { Minus, Plus, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/haptics';

export type PickerUnit = 'reps'|'sets'|'sec'|'min'|'kg';
type Style = 'bottom'|'right'|'center';
const PRESETS: Record<PickerUnit, number[]> = {sets:[1,2,3,4,5],reps:[5,8,10,12,15,20,25],sec:[30,60,90,120],min:[10,20,30,45],kg:[5,10,15,20,30,40,50,60]};
const closers=new Set<()=>void>();
export function closeAllNumberPickers(){closers.forEach(close=>close());}
export function PickerHost({children,className}:{children:ReactNode;className?:string}){return <div className={className}>{children}</div>;}
interface Props {value:number|null; onChange:(n:number)=>void; onClear?:()=>void; min?:number; max?:number; step?:number; decimals?:number; disabled?:boolean; unit?:PickerUnit; className?:string; 'aria-label'?:string;}
const modes:Style[]=['bottom','right','center'];
export function CircularRepPicker({value,onChange,onClear,min=1,max=50,step=1,decimals=0,disabled=false,unit='reps',className,'aria-label':label='Choose value'}:Props){
  const [open,setOpen]=useState(false),[raw,setRaw]=useState(''),[mode,setMode]=useState<Style>('bottom');
  const id=useId(),trigger=useRef<HTMLButtonElement>(null),dialog=useRef<HTMLDivElement>(null),svg=useRef<SVGSVGElement>(null),commitGuard=useRef(false);
  const parsed=raw.trim()===''?null:Number(raw);
  const valid=parsed!==null&&Number.isFinite(parsed)&&parsed>=min&&parsed<=max&&(unit==='kg'||Number.isInteger(parsed));
  const clamp=(n:number)=>Math.round(Math.max(min,Math.min(max,n))*10**Math.max(decimals,unit==='kg'?1:0))/10**Math.max(decimals,unit==='kg'?1:0);
  const choose=(n:number)=>{setRaw(String(clamp(n)));haptic(8)};
  useEffect(()=>{const close=()=>setOpen(false);closers.add(close);return()=>{closers.delete(close)}},[]);
  useEffect(()=>{if(!open)return;const before=document.body.style.overflow;document.body.style.overflow='hidden';dialog.current?.focus();
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}};
    document.addEventListener('keydown',key);return()=>{document.body.style.overflow=before;document.removeEventListener('keydown',key)};
  },[open]);
  function show(){if(disabled)return;closeAllNumberPickers();try{const s=localStorage.getItem('fitcoach_picker') as Style;if(modes.includes(s))setMode(s);}catch{}setRaw(value==null?'':String(value));commitGuard.current=false;setOpen(true);}
  function close(){setOpen(false);trigger.current?.focus();}
  function commit(n:number|null){if(commitGuard.current)return;if(n===null){if(!onClear)return;commitGuard.current=true;onClear();}else{commitGuard.current=true;onChange(clamp(n));}haptic(8);close();}
  const center=mode==='center',right=mode==='right',size=200,r=82;
  const cx=right?98:100,cy=center||right?100:98,start=center?130:right?90:180,sweep=center?280:180;
  const angle=(n:number)=>start+sweep*n;
  const pt=(a:number)=>({x:cx+r*Math.cos(a*Math.PI/180),y:cy+r*Math.sin(a*Math.PI/180)});
  const path=(ratio:number)=>{const a=pt(start),b=pt(angle(ratio));return `M ${a.x} ${a.y} A ${r} ${r} 0 ${sweep*ratio>180?1:0} 1 ${b.x} ${b.y}`;};
  const ratio=valid&&max>min?(parsed!-min)/(max-min):0,knob=pt(angle(ratio));
  const pointer=(e:React.PointerEvent<SVGSVGElement>)=>{const box=svg.current?.getBoundingClientRect();if(!box)return;const w=right?112:200,h=center||right?200:115;const x=(e.clientX-box.left)*w/box.width,y=(e.clientY-box.top)*h/box.height;let a=(Math.atan2(y-cy,x-cx)*180/Math.PI-start+720)%360;if(a>sweep)a=a>(360+sweep)/2?0:sweep;choose(min+Math.round(a/sweep*(max-min)/step)*step);};
  return <><button ref={trigger} type="button" disabled={disabled} aria-label={`${label}: ${value??'empty'}`} aria-haspopup="dialog" aria-expanded={open} onClick={show} className={cn('num flex min-h-10 min-w-0 items-center justify-center rounded-lg border border-line bg-soft px-2 text-sm font-bold text-ink disabled:border-transparent disabled:bg-transparent disabled:text-muted',className)}>{value==null?'—':Number(value.toFixed(Math.max(decimals,unit==='kg'?1:0)))}</button>
    {open&&typeof document!=='undefined'?createPortal(<div className={cn('fixed inset-0 z-[350] flex bg-black/60 p-2',mode==='bottom'?'items-end justify-center p-0':right?'items-center justify-end':'items-center justify-center')} onClick={close}>
      <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} onClick={e=>e.stopPropagation()} className={cn('max-h-[90dvh] overflow-y-auto border border-line bg-surface p-4 shadow-elev-3 outline-none',mode==='bottom'?'w-full max-w-md rounded-t-[24px] pb-[max(1rem,env(safe-area-inset-bottom))]':right?'w-[min(76vw,320px)] rounded-l-[24px]':'w-[min(92vw,360px)] rounded-[24px]')}>
        <div className="flex items-start gap-3"><div className="min-w-0 flex-1"><h3 id={id} className="text-base font-bold">{label}</h3><p className="text-xs text-muted">{unit.toUpperCase()} · {min}–{max}</p></div><button type="button" onClick={close} aria-label="Close picker" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-soft"><X className="h-5 w-5"/></button></div>
        <div className={cn('relative mx-auto mt-2 flex items-center justify-center',right?'flex-row-reverse':'') } style={{height:center?184:right?165:112,width:'100%'}}>
          <svg ref={svg} viewBox={`0 0 ${right?112:size} ${center||right?size:115}`} className="touch-none text-primary" style={{height:'100%',width:right?93:'184px'}} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);pointer(e);}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))pointer(e);}} aria-hidden>
            <path d={path(1)} fill="none" stroke="rgb(var(--line))" strokeWidth="10" strokeLinecap="round"/>
            {ratio>0&&<path d={path(ratio)} fill="none" stroke="currentColor" strokeWidth="10" strokeLinecap="round"/>}<circle cx={knob.x} cy={knob.y} r="6" fill="currentColor" stroke="rgb(var(--surface))" strokeWidth="2"/>
          </svg>
          <div className={cn('flex w-24 flex-col items-center',!right&&'absolute left-1/2 -translate-x-1/2',center?'top-[30%]':!right?'top-[36%]':'')}>
            <input aria-label={`${label} numeric input`} inputMode={unit==='kg'?'decimal':'numeric'} value={raw} onChange={e=>setRaw(e.target.value.replace(unit==='kg'?/[^0-9.]/g:/[^0-9]/g,'').slice(0,7))} onKeyDown={e=>{if(e.key==='Enter'&&valid)commit(parsed);}} placeholder="—" className="num w-full bg-transparent text-center text-4xl font-bold focus:ring-0"/>
            <span className="text-[10px] font-bold text-muted">{unit.toUpperCase()}</span>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2"><button type="button" onClick={()=>choose((parsed??min)-1)} aria-label="Decrease by one" className="grid h-11 w-11 place-items-center rounded-xl bg-soft"><Minus/></button><p className="text-center text-[11px] text-muted">Tap a preset to save</p><button type="button" onClick={()=>choose((parsed??min)+1)} aria-label="Increase by one" className="grid h-11 w-11 place-items-center rounded-xl bg-soft"><Plus/></button></div>
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">{PRESETS[unit].filter(n=>n>=min&&n<=max).map(n=><button key={n} type="button" onClick={()=>commit(n)} className={cn('num min-h-10 min-w-10 rounded-lg px-2 text-sm font-bold',parsed===n?'bg-primary text-on-primary':'bg-soft text-ink')}>{n}</button>)}</div>
        <div className="mt-3 flex gap-2"><button type="button" onClick={()=>setRaw('')} className="min-h-11 flex-1 rounded-xl bg-soft font-semibold">Clear</button><button type="button" disabled={!valid&&!(parsed===null&&onClear)} onClick={()=>commit(parsed)} className="min-h-11 flex-[2] rounded-xl bg-primary font-bold text-on-primary disabled:opacity-40">Done</button></div>
        <div className="mt-3 flex gap-1">{modes.map(s=><button key={s} type="button" aria-pressed={mode===s} onClick={()=>{setMode(s);try{localStorage.setItem('fitcoach_picker',s)}catch{}}} className={cn('min-h-9 flex-1 rounded-lg text-xs font-semibold',mode===s?'bg-primary-soft text-primary':'text-muted')}>{s==='center'?'Center':s==='right'?'Right arc':'Bottom'}</button>)}</div>
      </div>
    </div>,document.body):null}</>;
}
