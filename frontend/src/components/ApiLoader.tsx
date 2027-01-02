'use client';
import { Dumbbell } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { activity } from '@/lib/activity';
const empty=()=> '';
export function ApiLoader(){
  const label=useSyncExternalStore(activity.subscribe,activity.getSnapshot,empty);
  if(!label||typeof document==='undefined')return null;
  return createPortal(<div className="fixed inset-0 z-[500] grid place-items-center bg-black/55" role="status" aria-live="polite" aria-label={label}>
    <div className="w-[224px] rounded-[24px] border border-line bg-surface p-6 text-center shadow-elev-3">
      <div className="relative mx-auto mb-3 grid h-24 w-24 place-items-center text-primary"><svg className="absolute inset-0 h-full w-full animate-spin" viewBox="0 0 96 96" aria-hidden><circle cx="48" cy="48" r="36" stroke="rgb(var(--line))" strokeWidth="5" fill="none"/><path d="M12 48 A36 36 0 0 1 84 48" stroke="currentColor" strokeWidth="5" fill="none" strokeLinecap="round"/></svg><Dumbbell className="h-9 w-9" aria-hidden/></div>
      <p className="font-semibold">{label}</p><p className="mt-1 text-xs text-muted">Please wait…</p>
    </div>
  </div>,document.body);
}
