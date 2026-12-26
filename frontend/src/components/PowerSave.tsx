'use client';

import { BatteryLow } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/haptics';
import { setPowerSave, usePowerSave } from '@/lib/powerSave';

export function PowerSaveProvider({ children }: { children: ReactNode }) {
  const on = usePowerSave();
  return <MotionConfig reducedMotion={on ? 'always' : 'user'}>{children}</MotionConfig>;
}

/** Full-width on/off switch for the profile page. */
export function PowerSaveSwitch() {
  const on = usePowerSave();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => {
        haptic(8);
        setPowerSave(!on);
      }}
      className={cn(
        'flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left ring-1',
        on ? 'bg-primary-soft ring-primary' : 'tile-3d ring-line/40',
      )}
    >
      <BatteryLow className="h-5 w-5 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">Power saving mode</span>
        <span className="mt-0.5 block text-[11px] leading-snug text-muted">
          No animations, glow or blur, and a simple timer. Dark theme saves more on OLED screens.
        </span>
      </span>
      <span className={cn('flex h-6 w-11 shrink-0 rounded-full p-0.5', on ? 'justify-end bg-primary' : 'justify-start bg-line')}>
        <span className="h-5 w-5 rounded-full bg-white" />
      </span>
    </button>
  );
}
