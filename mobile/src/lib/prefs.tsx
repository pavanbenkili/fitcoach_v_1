import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, useColorScheme, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';
import * as SecureStore from 'expo-secure-store';
import { PALETTES } from './palettes';

export type Palette = keyof typeof PALETTES;
export type Colors = Record<keyof (typeof PALETTES)['lagoon']['light'], string>;
export interface Prefs {
  mode: 'system' | 'light' | 'dark';
  palette: Palette;
  powerSave: boolean;
  pickerStyle: 'right' | 'bottom' | 'center';
}

const KEY = 'fitcoach_prefs';
const DEFAULTS: Prefs = { mode: 'system', palette: 'lagoon', powerSave: false, pickerStyle: 'right' };

interface Value {
  prefs: Prefs;
  set: (patch: Partial<Prefs>) => void;
  colors: Colors;
  dark: boolean;
}
const Ctx = createContext<Value | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(DEFAULTS);
  const system = useColorScheme();

  useEffect(() => {
    (async () => {
      try {
        const raw = Platform.OS === 'web' ? localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
        if (raw) setPrefs((p) => ({ ...p, ...JSON.parse(raw) }));
      } catch {
        /* keep defaults */
      }
    })();
  }, []);

  const value = useMemo<Value>(() => {
    // Power saving forces a true-black dark theme: OLED screens switch those pixels off.
    const dark = prefs.powerSave || (prefs.mode === 'system' ? system === 'dark' : prefs.mode === 'dark');
    const base: Colors = PALETTES[prefs.palette]?.[dark ? 'dark' : 'light'] ?? PALETTES.lagoon.light;
    return {
      prefs,
      dark,
      colors: prefs.powerSave ? { ...base, bg: '#000000', surface: '#0b0b0c' } : base,
      set: (patch) =>
        setPrefs((p) => {
          const next = { ...p, ...patch };
          const raw = JSON.stringify(next);
          if (Platform.OS === 'web') localStorage.setItem(KEY, raw);
          else void SecureStore.setItemAsync(KEY, raw);
          return next;
        }),
    };
  }, [prefs, system]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePrefs() {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePrefs needs PrefsProvider');
  return v;
}
export const useColors = () => usePrefs().colors;

export function tap() {
  if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {});
}
export function buzz(pattern: number | number[] = 200) {
  if (Platform.OS !== 'web') Vibration.vibrate(pattern);
}
