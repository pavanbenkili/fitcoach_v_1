'use client';

import { useEffect, useState } from 'react';
import { PowerSaveSwitch } from '@/components/PowerSave';
import { ThemeToggle, persistThemePrefs } from '@/components/ThemeToggle';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/haptics';
import {
  FONTS,
  PALETTES,
  getThemePrefs,
  transitionThemePrefs,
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

  async function commit(patch: Partial<ThemePrefs>, e?: React.MouseEvent<HTMLElement>) {
    const next: ThemePrefs = { ...getThemePrefs(), ...patch };
    const r = e?.currentTarget.getBoundingClientRect();
    haptic(8);
    transitionThemePrefs(next, r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined);
    setPrefs(next);
    setSaving(true);
    try {
      await persistThemePrefs(next);
    } catch {
      /* local still applied */
    } finally {
      setSaving(false);
    }
  }

  function setPalette(palette: ThemePalette, e: React.MouseEvent<HTMLElement>) {
    void commit({ palette }, e);
  }

  function setFont(font: ThemeFont, e: React.MouseEvent<HTMLElement>) {
    void commit({ font }, e);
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

      <PowerSaveSwitch />

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Color theme</p>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PALETTES.map((p) => {
            const active = prefs.palette === p.id;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={(e) => setPalette(p.id, e)}
                  aria-pressed={active}
                  className={cn(
                    'pressable flex w-full flex-col items-start gap-2 rounded-2xl px-3 py-3 text-left ring-1',
                    active ? 'bg-primary-soft shadow-elev-2 ring-primary' : 'tile-3d ring-line/40 hover:ring-primary/40',
                  )}
                >
                  <span
                    className="h-8 w-8 rounded-full ring-1 ring-black/10"
                    style={{
                      backgroundColor: `rgb(${p.swatch})`,
                      backgroundImage:
                        'radial-gradient(circle at 32% 28%, rgb(255 255 255 / 0.55), rgb(255 255 255 / 0) 45%), radial-gradient(circle at 70% 80%, rgb(0 0 0 / 0.25), rgb(0 0 0 / 0) 55%)',
                      boxShadow: `0 4px 10px -3px rgb(${p.swatch} / 0.6)`,
                    }}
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
                  onClick={(e) => setFont(f.id, e)}
                  aria-pressed={active}
                  className={cn(
                    'pressable flex w-full flex-col items-start rounded-2xl px-3 py-3 text-left ring-1',
                    active ? 'bg-primary-soft shadow-elev-2 ring-primary' : 'tile-3d ring-line/40 hover:ring-primary/40',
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
