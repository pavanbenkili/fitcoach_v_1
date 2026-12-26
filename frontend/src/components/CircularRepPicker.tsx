'use client';

import { Minus, Plus } from 'lucide-react';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/haptics';
import { isPowerSave } from '@/lib/powerSave';

export type PickerUnit = 'reps' | 'sets' | 'sec' | 'min' | 'kg';

/** One-tap choices inside the dial. Any other value is picked on the outer bar. */
const PRESETS: Record<PickerUnit, number[]> = {
  sets: [1, 2, 3, 4],
  reps: [5, 8, 10, 12, 15, 20, 25],
  sec: [30, 60, 90, 120],
  min: [10, 20, 30, 45],
  kg: [5, 10, 15, 20, 30, 40, 50, 60],
};

interface Props {
  value: number | null;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Decimal places shown (e.g. 1 for kg). */
  decimals?: number;
  disabled?: boolean;
  unit?: PickerUnit;
  className?: string;
  'aria-label'?: string;
}
type CloseFn = () => void;
const openClosers = new Set<CloseFn>();

/** Close every mounted circular number dial (route change, sheets, etc.). */
export function closeAllNumberPickers() {
  for (const close of openClosers) close();
}

function roundTo(n: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

function formatNum(n: number, decimals: number): string {
  if (decimals <= 0) return String(Math.round(n));
  return roundTo(n, decimals).toFixed(decimals).replace(/\.?0+$/, '') || '0';
}

/* Dial geometry, in the dial's own 300 x 300 space. */
const SIZE = 300;
const C = SIZE / 2;
const R = 132; // drag bar
const R_PRESET = 88;
const START = 120; // degrees clockwise from 3 o'clock; the gap sits at the bottom
const SWEEP = 300;

function point(deg: number, r: number) {
  const a = (deg * Math.PI) / 180;
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
}

function arc(from: number, to: number) {
  const a = point(from, R);
  const b = point(to, R);
  return `M ${a.x} ${a.y} A ${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
}

const SlotContext = createContext<HTMLElement | null>(null);

/** Wrap a row of pickers: the open dial appears inside it, under the row, and pushes content down. */
export function PickerHost({ children, className }: { children: ReactNode; className?: string }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  return (
    <SlotContext.Provider value={slot}>
      <div className={className}>
        {children}
        <div ref={setSlot} />
      </div>
    </SlotContext.Provider>
  );
}

const pct = (n: number) => `${(n / SIZE) * 100}%`;

/**
 * Tap the round chip and it opens into a circular bar in place (no popup).
 * Tap a number to select it, or touch / drag the ring for any other value.
 */
export function CircularRepPicker({
  value,
  onChange,
  min = 1,
  max = 20,
  step = 1,
  decimals = 0,
  disabled = false,
  unit = 'reps',
  className,
  'aria-label': ariaLabel,
}: Props) {
  const dialId = useId();
  const gradId = `dial-${dialId.replace(/:/g, '')}`;
  const rootRef = useRef<HTMLDivElement>(null);
  const dialRef = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<SVGSVGElement>(null);
  const [open, setOpen] = useState(false);
  const [display, setDisplay] = useState<number | null>(value);
  const slot = useContext(SlotContext);
  const [dragging, setDragging] = useState(false);
  /** Latest picked value and last value sent to the parent, so each change is saved once. */
  const picked = useRef<number | null>(value);
  const saved = useRef<number | null>(value);
  const lastRatio = useRef(0);

  useEffect(() => {
    setDisplay(value);
    picked.current = value;
    saved.current = value;
  }, [value]);

  const presets = PRESETS[unit].filter((n) => n >= min && n <= max);

  function closeDial() {
    setOpen(false);
    setDragging(false);
  }

  function pick(n: number) {
    const next = roundTo(Math.min(max, Math.max(min, n)), decimals);
    if (next !== picked.current) haptic(8);
    picked.current = next;
    setDisplay(next);
  }

  function commit() {
    const n = picked.current;
    if (n == null || n === saved.current) return;
    saved.current = n;
    onChange(n);
  }

  function finish() {
    commit();
    closeDial();
  }

  function cancel() {
    picked.current = saved.current;
    setDisplay(saved.current);
    closeDial();
  }

  /** One step up or down, landing on a multiple of the step. */
  function nudge(dir: 1 | -1) {
    const from = picked.current ?? min;
    const k = (from - min) / step;
    const nextK = dir > 0 ? Math.floor(k + 1e-9) + 1 : Math.ceil(k - 1e-9) - 1;
    pick(min + nextK * step);
  }

  function pickFromPointer(e: ReactPointerEvent, first: boolean) {
    const box = sliderRef.current?.getBoundingClientRect();
    if (!box) return;
    const deg =
      (Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2) * 180) / Math.PI;
    let rel = (deg - START + 720) % 360;
    if (rel > SWEEP) rel = rel > (SWEEP + 360) / 2 ? 0 : SWEEP;
    let ratio = rel / SWEEP;
    // While dragging, don't jump across the gap from one end to the other.
    if (!first && Math.abs(ratio - lastRatio.current) > 0.6) ratio = lastRatio.current > 0.5 ? 1 : 0;
    lastRatio.current = ratio;
    pick(ratio >= 1 ? max : min + Math.round((ratio * (max - min)) / step) * step);
  }

  function onSliderKey(e: ReactKeyboardEvent) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') nudge(1);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') nudge(-1);
    else if (e.key === 'Home') pick(min);
    else if (e.key === 'End') pick(max);
    else if (e.key === 'Enter') finish();
    else return;
    e.preventDefault();
  }

  function toggleDial() {
    if (disabled) return;
    if (open) {
      finish();
      return;
    }
    closeAllNumberPickers();
    setOpen(true);
  }

  useEffect(() => {
    openClosers.add(closeDial);
    return () => {
      openClosers.delete(closeDial);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    dialRef.current?.scrollIntoView({ block: 'nearest', behavior: isPowerSave() ? 'auto' : 'smooth' });
  }, [open]);

  // Re-subscribes every render so finish() and cancel() are never stale.
  useEffect(() => {
    if (!open) return;
    const outside = (t: Node) => !rootRef.current?.contains(t) && !dialRef.current?.contains(t);
    const onPointerDown = (e: PointerEvent) => {
      if (outside(e.target as Node)) commit();
    };
    const onClick = (e: MouseEvent) => {
      if (outside(e.target as Node)) finish();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey);
    };
  });

  const ratio = display == null || max <= min ? 0 : Math.min(1, Math.max(0, (display - min) / (max - min)));
  const knob = point(START + SWEEP * ratio, R);
  const text = display != null ? formatNum(display, decimals) : '\u2014';

  const dial = open && (
    <div
      ref={dialRef}
      id={dialId}
      role="group"
      aria-label={`Pick ${unit}`}
      className="flex w-full scroll-mb-28 scroll-mt-20 flex-col items-center py-3"
    >
      <p className="mb-2 max-w-full truncate px-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
        {ariaLabel ?? `Select ${unit}`}
      </p>
      <div className="surface-3d relative aspect-square w-full max-w-[300px] select-none !rounded-full">
          <svg
            ref={sliderRef}
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            className="pointer-events-none absolute inset-0 h-full w-full outline-none [&:focus-visible_.knob]:stroke-[rgb(var(--ink))]"
            role="slider"
            tabIndex={0}
            aria-label={`${unit} bar`}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={display ?? min}
            aria-valuetext={`${text} ${unit}`}
            onKeyDown={onSliderKey}
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="1" x2="1" y2="0">
                <stop offset="0" stopColor="rgb(var(--primary))" />
                <stop offset="1" stopColor="rgb(var(--accent))" />
              </linearGradient>
            </defs>
            <path d={arc(START, START + SWEEP)} fill="none" stroke="rgb(var(--soft))" strokeWidth="18" strokeLinecap="round" />
            {Array.from({ length: 31 }, (_, i) => {
              const deg = START + (SWEEP * i) / 30;
              const from = point(deg, 118);
              const to = point(deg, i % 5 === 0 ? 110 : 114);
              return (
                <line
                  key={i}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={i / 30 <= ratio && ratio > 0 ? 'rgb(var(--primary))' : 'rgb(var(--line))'}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              );
            })}
            {ratio > 0 && (
              <path
                d={arc(START, START + SWEEP * ratio)}
                fill="none"
                stroke={`url(#${gradId})`}
                strokeWidth="18"
                strokeLinecap="round"
              />
            )}
            <circle
              className="knob"
              cx={knob.x}
              cy={knob.y}
              r={dragging ? 16 : 13}
              fill="rgb(var(--surface))"
              stroke="rgb(var(--primary))"
              strokeWidth="5"
            />
            {/* Wide invisible band so a fingertip hits the bar easily. */}
            <path
              d={arc(START, START + SWEEP)}
              fill="none"
              stroke="transparent"
              strokeWidth="36"
              strokeLinecap="round"
              className="cursor-pointer touch-none"
              style={{ pointerEvents: 'stroke' }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setDragging(true);
                pickFromPointer(e, true);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) pickFromPointer(e, false);
              }}
              onPointerUp={() => {
                setDragging(false);
                commit();
              }}
              onPointerCancel={() => setDragging(false)}
            />
          </svg>

          {presets.map((n, i) => {
            const p = point(-90 + (i * 360) / presets.length, R_PRESET);
            const selected = display === n;
            return (
              <button
                key={n}
                type="button"
                onClick={() => {
                  pick(n);
                  finish();
                }}
                aria-label={`${n} ${unit}`}
                aria-pressed={selected}
                className={cn(
                  'num absolute grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full',
                  'text-sm font-bold tabular-nums ring-1 transition-transform duration-100 active:scale-90',
                  selected ? 'btn-3d-primary text-on-primary ring-primary' : 'btn-3d-secondary text-ink ring-line',
                )}
                style={{ left: pct(p.x), top: pct(p.y) }}
              >
                {n}
              </button>
            );
          })}

          <button
            type="button"
            onClick={finish}
            aria-label={`Done, ${text} ${unit}`}
            className="absolute left-1/2 top-1/2 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-surface ring-1 ring-line transition-transform active:scale-95"
          >
            <span className="num font-display text-3xl font-bold leading-none tabular-nums text-ink">{text}</span>
            <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">{unit}</span>
            <span className="mt-1 text-[10px] font-bold uppercase tracking-wider text-primary">Done</span>
          </button>

          {([-1, 1] as const).map((dir) => {
            const Icon = dir < 0 ? Minus : Plus;
            return (
              <button
                key={dir}
                type="button"
                onClick={() => nudge(dir)}
                aria-label={dir < 0 ? `Decrease ${unit}` : `Increase ${unit}`}
                className="btn-3d-secondary absolute grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-ink ring-1 ring-line active:scale-90"
                style={{ left: pct(C + dir * 24), top: pct(278) }}
              >
                <Icon className="h-4 w-4" aria-hidden />
              </button>
            );
          })}
      </div>
    </div>
  );

  return (
    <div ref={rootRef} className={cn('relative', disabled && 'pointer-events-none', className)}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-controls={dialId}
        aria-expanded={open}
        aria-label={`${ariaLabel ?? `Select ${unit}`}: ${text} ${unit}`}
        disabled={disabled}
        onClick={toggleDial}
        className={cn(
          'relative mx-auto flex h-14 w-14 flex-col items-center justify-center rounded-full btn-3d-secondary text-ink',
          'transition duration-200 ease-out focus-visible:ring-2 focus-visible:ring-primary active:scale-95',
          open && 'ring-2 ring-primary',
          disabled && 'bg-transparent ring-1 ring-line/40',
        )}
      >
        <svg viewBox="0 0 56 56" className="pointer-events-none absolute inset-0 h-full w-full -rotate-90" aria-hidden>
          <circle cx="28" cy="28" r="25" fill="none" stroke="rgb(var(--line) / 0.5)" strokeWidth="4" />
          {ratio > 0 && (
            <circle
              cx="28"
              cy="28"
              r="25"
              fill="none"
              stroke="rgb(var(--primary))"
              strokeWidth="4"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${ratio * 100} 100`}
              opacity={disabled ? 0.35 : 1}
            />
          )}
        </svg>
        <span className="num text-base font-bold leading-none tabular-nums">{text}</span>
        <span className="mt-0.5 text-[9px] font-semibold uppercase leading-none tracking-wide opacity-60">{unit}</span>
      </button>
      {dial && (slot ? createPortal(dial, slot) : dial)}
    </div>
  );
}
