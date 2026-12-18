'use client';

import { useEffect, useState } from 'react';
import { ThemeToggle, saveThemePrefs } from '@/components/ThemeToggle';
import { cn } from '@/lib/cn';
import {
  FONTS,
  PALETTES,
  applyThemePrefs,
  getThemePrefs,
  type ThemeFont,
  type ThemePalette,
  type ThemePrefs,
} from '@/lib/theme';

/**
 * Full appearance controls for You → profile.
 * Palette + font change the whole app immediately and sync to the account when signed in.
 */
export function AppearancePanel() {
  const [prefs, setPrefs] = useState<ThemePrefs>(() => ({
    mode: 'light',
    palette: 'lagoon',
    font: 'sport',
  }));
  const [saving, setSaving] = useState(false);

  useEffect(() => setPrefs(getThemePrefs()), []);

  async function commit(patch: Partial<ThemePrefs>) {
    const next = applyThemePrefs({ ...getThemePrefs(), ...patch });
    setPrefs(next);
    setSaving(true);
    try {
      await saveThemePrefs(next);
    } catch {
      /* local still applied */
    } finally {
      setSaving(false);
    }
  }

  function setPalette(palette: ThemePalette) {
    void commit({ palette });
  }

  function setFont(font: ThemeFont) {
    void commit({ font });
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold sm:text-lg">Appearance</h2>
          <p className="text-xs text-muted sm:text-sm">
            Themes and fonts apply everywhere in FitCoach
            {saving ? ' · Saving…' : ''}.
          </p>
        </div>
        <ThemeToggle />
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Color theme</p>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PALETTES.map((p) => {
            const active = prefs.palette === p.id;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setPalette(p.id)}
                  aria-pressed={active}
                  className={cn(
                    'flex w-full flex-col items-start gap-2 rounded-2xl px-3 py-3 text-left ring-1 transition',
                    active ? 'bg-primary-soft ring-primary' : 'bg-soft ring-line/50 hover:ring-primary/40',
                  )}
                >
                  <span
                    className="h-7 w-7 rounded-full shadow-inner ring-1 ring-black/5"
                    style={{ backgroundColor: `rgb(${p.swatch})` }}
                    aria-hidden
                  />
                  <span>
                    <span className="block text-sm font-semibold">{p.title}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-muted">{p.blurb}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Font style</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {FONTS.map((f) => {
            const active = prefs.font === f.id;
            return (
              <li key={f.id}>
                <button
                  type="button"
                  onClick={() => setFont(f.id)}
                  aria-pressed={active}
                  className={cn(
                    'flex w-full flex-col items-start rounded-2xl px-3 py-3 text-left ring-1 transition',
                    active ? 'bg-primary-soft ring-primary' : 'bg-soft ring-line/50 hover:ring-primary/40',
                  )}
                >
                  <span
                    className="text-base font-semibold tracking-tight"
                    style={{
                      fontFamily:
                        f.id === 'soft'
                          ? 'Nunito, sans-serif'
                          : f.id === 'classic'
                            ? '"Source Serif 4", Georgia, serif'
                            : f.id === 'modern'
                              ? 'Outfit, sans-serif'
                              : 'var(--font-display)',
                    }}
                  >
                    {f.title}
                  </span>
                  <span className="mt-0.5 text-[11px] text-muted">{f.blurb}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
