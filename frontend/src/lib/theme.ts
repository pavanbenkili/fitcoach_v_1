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
  { id: 'slate', title: 'Slate', blurb: 'Clean minimal look', swatch: '90 102 112' },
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
  return { mode: 'light', palette: 'lagoon', font: 'sport' };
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
  }
  return next;
}

/** Convenience: only flip light/dark, keep palette + font. */
export function applyTheme(mode: ThemeMode) {
  return applyThemePrefs({ ...getThemePrefs(), mode });
}

export function isDarkTheme(mode: ThemeMode = getThemePrefs().mode) {
  return mode === 'dark';
}
