/** The user a trainer is currently editing. While set, training requests run as that user. */
export interface Acting {
  id: string;
  name: string;
}

const KEY = 'fitcoach_acting';

export const actingStore = {
  get(): Acting | null {
    if (typeof window === 'undefined') return null;
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? 'null');
    } catch {
      return null;
    }
  },
  set(value: Acting | null) {
    try {
      if (value) localStorage.setItem(KEY, JSON.stringify(value));
      else localStorage.removeItem(KEY);
    } catch {}
  },
};

/** Only training data is ever requested on a user's behalf, never account or admin calls. */
export const ACTING_PATHS = /^\/(me$|(profile|plans|workouts|exercises|progress)(\/|\?|$))/;
