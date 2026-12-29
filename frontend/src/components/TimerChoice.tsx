'use client';

import { Timer, TimerOff } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { WorkoutMode } from '@/lib/types';

/** 'auto' runs work and rest timers; 'normal' only counts the total workout time. */
const CHOICES = [
  { mode: 'auto', icon: Timer, title: 'With timer', blurb: 'Work and rest timers run automatically for each set.' },
  { mode: 'normal', icon: TimerOff, title: 'Without timer', blurb: 'No work or rest countdown. Only total time and your sets are saved.' },
] as const;

export function TimerChoice({ mode, onChange }: { mode: WorkoutMode; onChange: (mode: WorkoutMode) => void }) {
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {CHOICES.map(({ mode: value, icon: Icon, title, blurb }) => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => onChange(value)}
          className={cn('rounded-2xl p-4 text-left ring-1 transition', mode === value ? 'bg-primary-soft ring-primary' : 'bg-surface ring-line/50')}
        >
          <Icon className="mb-2 h-5 w-5 text-primary" aria-hidden />
          <p className="text-base font-semibold">{title}</p>
          <p className="mt-1 text-xs leading-snug text-muted">{blurb}</p>
        </button>
      ))}
    </div>
  );
}
