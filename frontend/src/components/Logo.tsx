import { useId } from 'react';
import { cn } from '@/lib/cn';

/** Three bars of different heights: the rhythm of a set. Rendered as a glossy, lit app icon. */
export function LogoMark({ className }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const sheen = `lm-sheen-${uid}`;
  const shade = `lm-shade-${uid}`;
  const drop = `lm-drop-${uid}`;
  return (
    <svg viewBox="0 0 64 64" className={cn('h-9 w-9', className)} aria-hidden>
      <defs>
        <linearGradient id={sheen} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.38" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={shade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.22" />
        </linearGradient>
        <filter id={drop} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1.2" floodColor="#000" floodOpacity="0.28" />
        </filter>
      </defs>
      <rect width="64" height="64" rx="16" className="fill-primary" />
      <rect width="64" height="64" rx="16" fill={`url(#${shade})`} />
      <g filter={`url(#${drop})`}>
        <rect x="14" y="30" width="8" height="20" rx="4" className="fill-on-primary" opacity="0.7" />
        <rect x="28" y="16" width="8" height="34" rx="4" className="fill-on-primary" />
        <rect x="42" y="24" width="8" height="26" rx="4" className="fill-on-primary" opacity="0.85" />
      </g>
      <rect width="64" height="64" rx="16" fill={`url(#${sheen})`} />
      <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="15.25" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="1.5" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark className="drop-shadow-[0_4px_10px_rgb(var(--primary)/0.35)]" />
      <span className="font-display text-xl font-semibold tracking-tight">FitCoach</span>
    </span>
  );
}
