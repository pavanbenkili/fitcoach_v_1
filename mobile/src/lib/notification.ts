import { requireOptionalNativeModule } from 'expo-modules-core';
import { PermissionsAndroid, Platform } from 'react-native';

export interface TimerNotice {
  title: string;
  detail: string;
  mode: 'work' | 'rest' | 'paused' | 'idle';
  /** Clock times in ms since 1970; durations in ms. */
  endAt?: number;
  startedAt: number;
  duration?: number;
  remaining?: number;
  /** Share of sets done, shown on the bar when no countdown is running. */
  percent: number;
  saver: boolean;
}

// Only the Android app has this; in a browser both calls do nothing.
const native = requireOptionalNativeModule<{ show(n: TimerNotice): void; stop(): void }>('WorkoutNotification');
let asked: Promise<unknown> | null = null;
let version = 0;

export async function showTimerNotice(notice: TimerNotice) {
  if (!native) return;
  const mine = ++version;
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    asked ??= PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => {});
    await asked;
  }
  // A newer update or a stop arrived while the permission question was open.
  if (mine === version) native.show(notice);
}

export function stopTimerNotice() {
  version++;
  native?.stop();
}
