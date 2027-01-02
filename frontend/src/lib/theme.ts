/** Brightness mode */
export type ThemeMode = 'light' | 'dark';

/** Color stories that swap primary + surfaces across the whole app */
export type ThemePalette =
  | 'lagoon'
  | 'blush'
  | 'coral'
  | 'mint'
  | 'ocean'
  | 'ember'
  | 'slate';

/** Font pairings applied app-wide via CSS variables */
export type ThemeFont = 'sport' | 'soft' | 'classic' | 'modern';

export interface ThemePrefs {
  mode: ThemeMode;
  palette: ThemePalette;
  font: ThemeFont;
}

const KEY = 'fitcoach_theme';

export const PALETTES: {
  id: ThemePalette;
  title: string;
  blurb: string;
  /** Sample swatch RGB for the picker chip */
  swatch: string;
}[] = [
  { id: 'lagoon', title: 'Lagoon', blurb: 'Calm default for every age', swatch: '47 111 126' },
  { id: 'blush', title: 'Blush pink', blurb: 'Soft and friendly', swatch: '214 110 140' },
  { id: 'coral', title: 'Coral', blurb: 'Bright youthful energy', swatch: '232 112 88' },
  { id: 'mint', title: 'Mint', blurb: 'Simple and fresh', swatch: '56 148 122' },
  { id: 'ocean', title: 'Ocean', blurb: 'Steady and grown-up', swatch: '54 98 168' },
  { id: 'ember', title: 'Ember', blurb: 'Bold training vibe', swatch: '196 84 52' },
  { id: 'slate', title: 'Forge', blurb: 'Graphite and performance lime', swatch: '197 244 109' },
];

export const FONTS: {
  id: ThemeFont;
  title: string;
  blurb: string;
}[] = [
  { id: 'sport', title: 'Athletic', blurb: 'Strong display + clear body' },
  { id: 'soft', title: 'Soft & friendly', blurb: 'Rounded type for a lighter feel' },
  { id: 'classic', title: 'Classic', blurb: 'Serif headlines, calm body' },
  { id: 'modern', title: 'Modern', blurb: 'Simple geometric letters' },
];

const PALETTE_SET = new Set(PALETTES.map((p) => p.id));
const FONT_SET = new Set(FONTS.map((f) => f.id));

export function defaultThemePrefs(): ThemePrefs {
  return { mode: 'dark', palette: 'slate', font: 'sport' };
}

/** Accepts legacy "light"/"dark" or packed "light:blush:soft". */
export function parseThemePrefs(raw: string | null | undefined): ThemePrefs {
  const fallback = defaultThemePrefs();
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (trimmed === 'light' || trimmed === 'dark') {
    return { ...fallback, mode: trimmed };
  }
  const [mode, palette, font] = trimmed.split(':');
  return {
    mode: mode === 'dark' ? 'dark' : 'light',
    palette: PALETTE_SET.has(palette as ThemePalette) ? (palette as ThemePalette) : fallback.palette,
    font: FONT_SET.has(font as ThemeFont) ? (font as ThemeFont) : fallback.font,
  };
}

export function packThemePrefs(prefs: ThemePrefs): string {
  return `${prefs.mode}:${prefs.palette}:${prefs.font}`;
}

export function getThemePrefs(): ThemePrefs {
  try {
    return parseThemePrefs(localStorage.getItem(KEY));
  } catch {
    return defaultThemePrefs();
  }
}

/** @deprecated use getThemePrefs().mode */
export function getThemeMode(): ThemeMode {
  return getThemePrefs().mode;
}

/** Apply prefs to <html> and persist locally. */
export function applyThemePrefs(prefs: ThemePrefs) {
  const next: ThemePrefs = {
    mode: prefs.mode === 'dark' ? 'dark' : 'light',
    palette: PALETTE_SET.has(prefs.palette) ? prefs.palette : 'lagoon',
    font: FONT_SET.has(prefs.font) ? prefs.font : 'sport',
  };
  try {
    localStorage.setItem(KEY, packThemePrefs(next));
  } catch {
    /* ignore quota / private mode */
  }
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.setAttribute('data-theme', next.mode);
    root.setAttribute('data-palette', next.palette);
    root.setAttribute('data-font', next.font);
    syncStatusBarColor();
  }
  return next;
}

/** Match the browser / OS status bar to the current palette background, like a native app. */
export function syncStatusBarColor() {
  if (typeof document === 'undefined') return;
  const rgb = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (!rgb) return;
  const color = `rgb(${rgb.split(/\s+/).join(',')})`;
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  if (metas.length === 0) {
    const m = document.createElement('meta');
    m.name = 'theme-color';
    m.content = color;
    document.head.appendChild(m);
    return;
  }
  metas.forEach((m) => {
    m.removeAttribute('media');
    m.content = color;
  });
}

/**
 * Apply prefs with a View Transition: the new theme grows as a circle from `origin`
 * (usually the tapped control). Falls back to an instant swap where unsupported.
 */
export function transitionThemePrefs(prefs: ThemePrefs, origin?: { x: number; y: number }): ThemePrefs {
  if (typeof document === 'undefined') return applyThemePrefs(prefs);
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!doc.startViewTransition || reduce) return applyThemePrefs(prefs);

  const root = document.documentElement;
  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? 0;
  const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.style.setProperty('--vt-x', `${x}px`);
  root.style.setProperty('--vt-y', `${y}px`);
  root.style.setProperty('--vt-r', `${r}px`);
  root.classList.add('theme-vt');

  let applied: ThemePrefs = prefs;
  const t = doc.startViewTransition(() => {
    applied = applyThemePrefs(prefs);
  });
  t.finished.finally(() => root.classList.remove('theme-vt'));
  return applied;
}

/** Convenience: only flip light/dark, keep palette + font. */
export function applyTheme(mode: ThemeMode) {
  return applyThemePrefs({ ...getThemePrefs(), mode });
}

export function isDarkTheme(mode: ThemeMode = getThemePrefs().mode) {
  return mode === 'dark';
}
