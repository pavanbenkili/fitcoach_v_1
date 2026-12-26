'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { usePowerSave } from '@/lib/powerSave';

export type Phase = 'work' | 'rest' | 'idle' | 'done';

/** Phase colors as "R G B" triplets: green = working, blue = resting. */
export const PHASE_RGB: Record<Phase, { a: string; b: string }> = {
  work: { a: '52 211 153', b: '16 185 129' },
  rest: { a: '56 189 248', b: '99 102 241' },
  idle: { a: '161 161 170', b: '113 113 122' },
  done: { a: '52 211 153', b: '16 185 129' },
};

const VB = 320;
const C = VB / 2;
const R = 128; // main arc
const R_OUT = 150; // overall-progress ring
const TICKS = 60;

/**
 * Large circular timer. `fill` (0–100) drives the main arc; `overall` (0–100) the thin outer ring.
 * Working pulses with energy, resting breathes slowly, so the state reads at a glance.
 */
export function PhaseRing({
  phase,
  fill,
  overall,
  urgent = false,
  size = 'lg',
  children,
  className,
}: {
  phase: Phase;
  fill: number;
  overall: number;
  /** Final seconds: ring flashes brighter. */
  urgent?: boolean;
  size?: 'lg' | 'sm';
  children?: ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const saving = usePowerSave();
  const uid = useId().replace(/:/g, '');
  const grad = `pr-grad-${uid}`;
  const glow = `pr-glow-${uid}`;
  const { a, b } = PHASE_RGB[phase];
  const pct = Math.min(100, Math.max(0, fill)) / 100;
  const circ = 2 * Math.PI * R;
  const circOut = 2 * Math.PI * R_OUT;
  const angle = pct * Math.PI * 2 - Math.PI / 2;
  const knob = { x: C + R * Math.cos(angle), y: C + R * Math.sin(angle) };
  const small = size === 'sm';
  const stroke = small ? 26 : 18;

  const breathe =
    reduce || phase === 'idle' || phase === 'done'
      ? undefined
      : phase === 'rest'
        ? { scale: [1, 1.025, 1], transition: { duration: 4, repeat: Infinity, ease: 'easeInOut' as const } }
        : { scale: [1, 1.012, 1], transition: { duration: 1.2, repeat: Infinity, ease: 'easeInOut' as const } };

  // Power saving: two flat circles, redrawn once a second. No glow, ticks or motion.
  if (saving) {
    return (
      <div className={cn('relative aspect-square', small ? 'w-16' : 'w-[min(78vw,20rem)]', className)}>
        <svg viewBox={`0 0 ${VB} ${VB}`} className="h-full w-full" aria-hidden>
          <circle cx={C} cy={C} r={R} fill="none" stroke="rgb(39 39 42)" strokeWidth={stroke} />
          {pct > 0 && (
            <circle
              cx={C}
              cy={C}
              r={R}
              fill="none"
              stroke={`rgb(${a})`}
              strokeWidth={stroke}
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - pct)}
              transform={`rotate(-90 ${C} ${C})`}
            />
          )}
        </svg>
        {children && <div className="absolute inset-0 grid place-items-center text-center">{children}</div>}
      </div>
    );
  }

  return (
    <div className={cn('relative aspect-square', small ? 'w-16' : 'w-[min(78vw,20rem)]', className)}>
      {/* Halo behind the ring */}
      {!small && (
        <motion.div
          aria-hidden
          className="absolute inset-[8%] rounded-full blur-3xl"
          style={{ backgroundColor: `rgb(${a} / 0.28)` }}
          animate={
            reduce
              ? undefined
              : phase === 'work'
                ? { opacity: [0.55, 1, 0.55] }
                : phase === 'rest'
                  ? { opacity: [0.35, 0.75, 0.35] }
                  : { opacity: 0.25 }
          }
          transition={{ duration: phase === 'work' ? 1.2 : 4, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}

      <motion.svg viewBox={`0 0 ${VB} ${VB}`} className="relative h-full w-full" animate={breathe} aria-hidden>
        <defs>
          <linearGradient id={grad} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={`rgb(${a})`} />
            <stop offset="1" stopColor={`rgb(${b})`} />
          </linearGradient>
          <filter id={glow} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={urgent ? 7 : 5} result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Recessed dial face */}
        {!small && (
          <>
            <circle cx={C} cy={C} r={R + stroke / 2 + 4} fill="rgb(24 24 27)" />
            <circle cx={C} cy={C} r={R - stroke / 2 - 4} fill="none" stroke="rgb(255 255 255 / 0.04)" strokeWidth="1" />
          </>
        )}

        {/* Overall workout progress (outer hairline ring) */}
        {!small && (
          <>
            <circle cx={C} cy={C} r={R_OUT} fill="none" stroke="rgb(255 255 255 / 0.07)" strokeWidth={4} />
            <circle
              cx={C}
              cy={C}
              r={R_OUT}
              fill="none"
              stroke="rgb(255 255 255 / 0.55)"
              strokeWidth={4}
              strokeLinecap="round"
              strokeDasharray={circOut}
              strokeDashoffset={circOut * (1 - Math.min(100, Math.max(0, overall)) / 100)}
              transform={`rotate(-90 ${C} ${C})`}
              style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.22,1,0.36,1)' }}
            />
          </>
        )}

        {/* Watch ticks: light up as time passes */}
        {!small &&
          Array.from({ length: TICKS }).map((_, i) => {
            const t = i / TICKS;
            const ang = t * Math.PI * 2 - Math.PI / 2;
            const major = i % 5 === 0;
            const r1 = R - stroke / 2 - 10;
            const r2 = r1 - (major ? 10 : 5);
            const lit = t <= pct && pct > 0;
            return (
              <line
                key={i}
                x1={C + r1 * Math.cos(ang)}
                y1={C + r1 * Math.sin(ang)}
                x2={C + r2 * Math.cos(ang)}
                y2={C + r2 * Math.sin(ang)}
                stroke={lit ? `rgb(${a} / ${major ? 0.95 : 0.7})` : `rgb(255 255 255 / ${major ? 0.18 : 0.08})`}
                strokeWidth={major ? 2.5 : 1.5}
                strokeLinecap="round"
              />
            );
          })}

        {/* Track */}
        <circle cx={C} cy={C} r={R} fill="none" stroke="rgb(255 255 255 / 0.07)" strokeWidth={stroke} />
        {/* Progress arc */}
        <circle
          cx={C}
          cy={C}
          r={R}
          fill="none"
          stroke={`url(#${grad})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct)}
          transform={`rotate(-90 ${C} ${C})`}
          filter={`url(#${glow})`}
          style={{ transition: 'stroke-dashoffset 0.12s linear, stroke 0.4s ease' }}
          opacity={pct > 0 ? 1 : 0}
        />
        {/* Glossy highlight along the arc */}
        {pct > 0 && (
          <circle
            cx={C}
            cy={C}
            r={R - stroke / 4}
            fill="none"
            stroke="rgb(255 255 255 / 0.28)"
            strokeWidth={stroke / 5}
            strokeLinecap="round"
            strokeDasharray={2 * Math.PI * (R - stroke / 4)}
            strokeDashoffset={2 * Math.PI * (R - stroke / 4) * (1 - pct)}
            transform={`rotate(-90 ${C} ${C})`}
            style={{ transition: 'stroke-dashoffset 0.12s linear' }}
          />
        )}
        {/* Leading knob */}
        {pct > 0 && pct < 1 && (
          <g filter={`url(#${glow})`}>
            <circle cx={knob.x} cy={knob.y} r={stroke / 2 + 3} fill={`rgb(${a})`} />
            <circle cx={knob.x} cy={knob.y} r={stroke / 2 - 3} fill="#fff" />
          </g>
        )}
      </motion.svg>

      {children && <div className="absolute inset-0 grid place-items-center text-center">{children}</div>}
    </div>
  );
}
