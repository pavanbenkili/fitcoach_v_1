'use client';

import { MotionGlobalConfig } from 'motion/react';
import { useSyncExternalStore } from 'react';

/** Device-only setting: battery is a property of the phone, not of the account. */
const KEY = 'fitcoach_power_save';
const listeners = new Set<() => void>();

export function isPowerSave(): boolean {
  return typeof document !== 'undefined' && document.documentElement.getAttribute('data-power') === 'save';
}

export function setPowerSave(on: boolean) {
  const root = document.documentElement;
  if (on) root.setAttribute('data-power', 'save');
  else root.removeAttribute('data-power');
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* private mode: still applies until reload */
  }
  MotionGlobalConfig.skipAnimations = on;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// The layout script sets the attribute before first paint; match the animation library to it.
if (isPowerSave()) MotionGlobalConfig.skipAnimations = true;

export function usePowerSave(): boolean {
  return useSyncExternalStore(subscribe, isPowerSave, () => false);
}
