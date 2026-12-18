'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, tokenStore } from '@/lib/api';
import { cn } from '@/lib/cn';
import {
  applyThemePrefs,
  getThemePrefs,
  packThemePrefs,
  type ThemeMode,
  type ThemePrefs,
} from '@/lib/theme';

/**
 * Quick light/dark switch. Keeps palette + font; full picker lives on You → Appearance.
 */
export function ThemeToggle({ compact = false, className }: { compact?: boolean; className?: string }) {
  const [prefs, setPrefs] = useState<ThemePrefs>(() => ({ mode: 'light', palette: 'lagoon', font: 'sport' }));

  useEffect(() => setPrefs(getThemePrefs()), []);

  const toggle = async () => {
    const next: ThemePrefs = { ...prefs, mode: prefs.mode === 'dark' ? 'light' : 'dark' };
    setPrefs(next);
    applyThemePrefs(next);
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
      className={cn('inline-flex items-center gap-2 rounded-full bg-soft p-1 transition', className)}
    >
      {!compact && (
        <span className="pl-2 text-xs font-medium text-muted">{dark ? 'Dark' : 'Light'}</span>
      )}
      <span
        className={cn(
          'relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors duration-300',
          dark ? 'bg-primary' : 'bg-line/80',
        )}
      >
        <span
          className={cn(
            'absolute grid h-6 w-6 place-items-center rounded-full bg-surface text-ink shadow-sm transition-transform duration-300 ease-out',
            dark ? 'translate-x-7' : 'translate-x-1',
          )}
        >
          {dark ? <Moon className="h-3.5 w-3.5" aria-hidden /> : <Sun className="h-3.5 w-3.5" aria-hidden />}
        </span>
      </span>
    </button>
  );
}

/** Persist current prefs to API (used by Appearance panel). */
export async function saveThemePrefs(prefs: ThemePrefs) {
  applyThemePrefs(prefs);
  if (!tokenStore.get()) return;
  await api('/me/theme', {
    method: 'PUT',
    body: { theme: prefs.mode, palette: prefs.palette, font: prefs.font, preference: packThemePrefs(prefs) },
  });
}

export type { ThemeMode };
