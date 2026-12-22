/**
 * Tiny haptic tick on supporting devices (Android Chrome). Silent no-op elsewhere
 * and when the user prefers reduced motion.
 */
export function haptic(pattern: number | number[] = 8) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* ignore */
  }
}
