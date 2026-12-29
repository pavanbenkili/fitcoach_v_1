import type { WorkoutMode } from '../lib/types';
import { Choice, T } from './ui';

/** 'auto' runs work and rest timers; 'normal' only counts the total workout time. */
export function TimerChoice({ mode, onChange }: { mode: WorkoutMode; onChange: (mode: WorkoutMode) => void }) {
  return (
    <>
      <T weight="700">How do you want to train?</T>
      <Choice title="With timer" blurb="Work and rest timers run automatically for each set." selected={mode === 'auto'} onPress={() => onChange('auto')} />
      <Choice title="Without timer" blurb="No work or rest countdown. Only total time and your sets are saved." selected={mode === 'normal'} onPress={() => onChange('normal')} />
    </>
  );
}
