/** A foreground request gets its own two-second grace period. Background sync is silent. */
export const LOADER_DELAY_MS = 2000;
let serial = 0;
const slow = new Map<number, string>();
let snapshot = '';
const listeners = new Set<() => void>();

function publish() {
  const next = [...slow.values()].at(-1) ?? '';
  if (snapshot === next) return;
  snapshot = next;
  listeners.forEach(fn => fn());
}

export const activity = {
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  getSnapshot: () => snapshot,
  begin(label: string) {
    const id = ++serial;
    // Do not show the popup or change its label until this request is actually slow.
    const timer = setTimeout(() => {
      slow.set(id, label);
      publish();
    }, LOADER_DELAY_MS);
    return () => {
      clearTimeout(timer);
      if (slow.delete(id)) publish();
    };
  },
};
