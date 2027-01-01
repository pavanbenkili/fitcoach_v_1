import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import type { DayTargets, PlannedSet } from './setRules';
export { editTarget, makeTargets, type DayTargets, type PlannedSet } from './setRules';

// The deployed plans API currently accepts one target rep count per exercise and no
// planned weight. These device-local extras are attached to the immutable plan-day
// ID, so replacing a plan cannot accidentally reuse targets from an older plan.
const key = (dayId: string, exerciseId: string) => `fitcoach_target_${dayId}_${exerciseId}`;
const writes = new Map<string, Promise<void>>();
function serialWrite(k: string, work: () => Promise<void>) {
  const next = (writes.get(k) ?? Promise.resolve()).catch(() => {}).then(work);
  writes.set(k, next);
  void next.finally(() => { if (writes.get(k) === next) writes.delete(k); }).catch(() => {});
  return next;
}
export const deviceData = {
  async get<T>(k: string): Promise<T | null> {
    try {
      await writes.get(k)?.catch(() => {});
      const raw = Platform.OS === 'web' ? localStorage.getItem(k) : await SecureStore.getItemAsync(k);
      return raw ? JSON.parse(raw) as T : null;
    } catch { return null; }
  },
  async set(k: string, data: unknown) {
    const raw = JSON.stringify(data);
    return serialWrite(k, async () => {
      if (Platform.OS === 'web') localStorage.setItem(k, raw);
      else await SecureStore.setItemAsync(k, raw);
    });
  },
  async remove(k: string) {
    return serialWrite(k, async () => {
      if (Platform.OS === 'web') localStorage.removeItem(k);
      else await SecureStore.deleteItemAsync(k);
    });
  },
};

export async function readDayTargets(dayId: string, exerciseIds: string[]): Promise<DayTargets> {
  const pairs = await Promise.all(exerciseIds.map(async id => [id, await deviceData.get<PlannedSet[]>(key(dayId, id))] as const));
  const result: DayTargets = {};
  for (const [id, value] of pairs) if (Array.isArray(value)) result[id] = value;
  return result;
}

export async function writeDayTargets(dayId: string, targets: DayTargets) {
  await Promise.all(Object.entries(targets).map(([id, rows]) => deviceData.set(key(dayId, id), rows)));
}

