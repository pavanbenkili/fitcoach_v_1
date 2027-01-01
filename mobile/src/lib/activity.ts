/** Tracks foreground requests, including concurrent requests. Background sync is silent. */
let serial = 0;
const pending = new Map<number, string>();
let snapshot = '';
const listeners = new Set<() => void>();
function publish() {
  const next = [...pending.values()].at(-1) ?? '';
  if (snapshot === next) return;
  snapshot = next;
  listeners.forEach(fn => fn());
}
export const activity = {
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  getSnapshot: () => snapshot,
  begin(label: string) {
    const id = ++serial;
    pending.set(id, label);
    publish();
    return () => { pending.delete(id); publish(); };
  },
};
