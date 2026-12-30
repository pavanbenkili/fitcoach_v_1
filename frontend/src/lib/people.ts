/** One colour per trained user, by their place in the (name sorted) list, so nobody is mixed up. */
export const PERSON_COLORS = ['#4f46e5', '#c2410c', '#be185d', '#0f766e', '#7e22ce', '#4d7c0f'];
export const personColor = (index: number) => PERSON_COLORS[Math.max(0, index) % PERSON_COLORS.length];
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
