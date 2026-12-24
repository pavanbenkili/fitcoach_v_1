/**
 * Unsaved plan edits, kept in this browser only until "Save plan" succeeds.
 * `base` records the saved plan the draft started from, so a draft is ignored
 * once that plan has changed (for example, edited on another device).
 */
interface Stored<T> {
  base: string;
  value: T;
}

const PREFIX = 'fitcoach_plan_draft';

export function draftKey(userId: string, weekday: number | null) {
  return `${PREFIX}:${userId}:${weekday ?? 'week'}`;
}

export function readDraft<T>(key: string, base: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Stored<T>;
    return stored.base === base ? stored.value : null;
  } catch {
    return null;
  }
}

export function writeDraft<T>(key: string, base: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify({ base, value } satisfies Stored<T>));
  } catch {}
}

export function clearDraft(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {}
}
