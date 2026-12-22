'use client';

import { Moon, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { api, tokenStore } from '@/lib/api';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/haptics';
import {
  applyThemePrefs,
  getThemePrefs,
  packThemePrefs,
  transitionThemePrefs,
  type ThemeMode,
  type ThemePrefs,
} from '@/lib/theme';

/**
 * Quick light/dark switch. Keeps palette + font; full picker lives on You → Appearance.
 */
export function ThemeToggle({ compact = false, className }: { compact?: boolean; className?: string }) {
  const [prefs, setPrefs] = useState<ThemePrefs>(() => ({ mode: 'light', palette: 'lagoon', font: 'sport' }));

  useEffect(() => setPrefs(getThemePrefs()), []);

  const toggle = async (e: React.MouseEvent<HTMLButtonElement>) => {
    const next: ThemePrefs = { ...prefs, mode: prefs.mode === 'dark' ? 'light' : 'dark' };
    setPrefs(next);
    haptic(10);
    const r = e.currentTarget.getBoundingClientRect();
    transitionThemePrefs(next, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    if (tokenStore.get()) {
      try {
        await api('/me/theme', {
          method: 'PUT',
          body: { theme: next.mode, palette: next.palette, font: next.font, preference: packThemePrefs(next) },
        });
      } catch {
        // Local preference still applies if the network call fails.
      }
    }
  };

  const dark = prefs.mode === 'dark';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggle}
      className={cn('inline-flex items-center gap-2 rounded-full p-1', !compact && 'well-3d', className)}
    >
      {!compact && (
        <span className="pl-2 text-xs font-medium text-muted">{dark ? 'Dark' : 'Light'}</span>
      )}
      <span
        className={cn(
          'relative inline-flex h-8 w-14 shrink-0 items-center rounded-full shadow-well transition-colors duration-300',
          dark ? 'bg-primary/90' : 'bg-line/70',
        )}
      >
        <motion.span
          initial={false}
          animate={{ x: dark ? 28 : 4, rotate: dark ? 360 : 0 }}
          transition={{ type: 'spring', stiffness: 520, damping: 30 }}
          className="btn-3d-secondary absolute left-0 grid h-6 w-6 place-items-center rounded-full text-ink"
        >
          {dark ? <Moon className="h-3.5 w-3.5" aria-hidden /> : <Sun className="h-3.5 w-3.5 text-accent" aria-hidden />}
        </motion.span>
      </span>
    </button>
  );
}

/** Persist current prefs to API (used by Appearance panel). */
export async function saveThemePrefs(prefs: ThemePrefs) {
  applyThemePrefs(prefs);
  await persistThemePrefs(prefs);
}

/** Sync prefs to the account without touching the DOM (caller already applied them). */
export async function persistThemePrefs(prefs: ThemePrefs) {
  if (!tokenStore.get()) return;
  await api('/me/theme', {
    method: 'PUT',
    body: { theme: prefs.mode, palette: prefs.palette, font: prefs.font, preference: packThemePrefs(prefs) },
  });
}

export type { ThemeMode };
