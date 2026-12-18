'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';

interface Props {
  value: number | null;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Cap how many values appear on the ring; extras use the + center input. */
  maxTicks?: number;
  /** Decimal places for display / custom entry (e.g. 1 for kg). */
  decimals?: number;
  disabled?: boolean;
  unit?: string;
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

function allSteps(min: number, max: number, step: number, decimals: number): number[] {
  const out: number[] = [];
  const s = step > 0 ? step : 1;
  for (let n = min; n <= max + s * 1e-9; n += s) {
    out.push(roundTo(n, decimals));
  }
  return out;
}

function buildNumbers(
  min: number,
  max: number,
  step: number,
  value: number | null,
  maxTicks: number | undefined,
  decimals: number,
): number[] {
  const all = allSteps(min, max, step, decimals);
  let picked: number[];
  if (!maxTicks || all.length <= maxTicks) {
    picked = all;
  } else {
    const ticks = Math.max(2, maxTicks);
    const set = new Set<number>();
    for (let i = 0; i < ticks; i++) {
      const idx = Math.round((i / (ticks - 1)) * (all.length - 1));
      set.add(all[idx]);
    }
    picked = [...set].sort((a, b) => a - b);
  }
  if (
    value != null &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max &&
    !picked.some((n) => Math.abs(n - value) < 1e-9)
  ) {
    picked.push(roundTo(value, decimals));
    picked.sort((a, b) => a - b);
  }
  return picked;
}

interface DialPos {
  left: number;
  top: number;
  size: number;
}

/**
 * Click the input to open the dial (portal → always fully on-screen).
 * Tap a ring number → fills the input and closes.
 * Tap "+" → type any number in the middle of the circle.
 */
export function CircularRepPicker({
  value,
  onChange,
  min = 1,
  max = 20,
  step = 1,
  maxTicks,
  decimals = 0,
  disabled = false,
  unit = 'reps',
  className,
  'aria-label': ariaLabel,
}: Props) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const dialRef = useRef<HTMLDivElement>(null);
  const centerRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [centerEdit, setCenterEdit] = useState(false);
  const [centerText, setCenterText] = useState('');
  const [display, setDisplay] = useState<number | null>(value);
  const [pos, setPos] = useState<DialPos | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setDisplay(value);
  }, [value]);

  const tickCap = maxTicks != null ? Math.min(maxTicks, 8) : 6;
  const numbers = buildNumbers(min, max, step, display, tickCap, decimals);
  const count = numbers.length + 1;
  const radius = count > 8 ? 78 : count > 6 ? 70 : 62;
  const dialSize = radius * 2 + 52;

  function closeDial() {
    setOpen(false);
    setCenterEdit(false);
    setPos(null);
  }

  function applyValue(n: number) {
    const next = roundTo(Math.min(max, Math.max(min, n)), decimals);
    setDisplay(next);
    onChange(next);
    closeDial();
  }

  function placeDial() {
    const el = rootRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const margin = 10;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Prefer above the chip; flip below if there is not enough room.
    const spaceAbove = rect.top - margin;
    const spaceBelow = vh - rect.bottom - margin;
    let top: number;
    if (spaceAbove >= dialSize || spaceAbove >= spaceBelow) {
      top = rect.top - dialSize - 8;
    } else {
      top = rect.bottom + 8;
    }

    // Center on the chip, then clamp so the full circle stays in the viewport.
    let left = rect.left + rect.width / 2 - dialSize / 2;
    left = Math.min(Math.max(margin, left), vw - dialSize - margin);
    top = Math.min(Math.max(margin, top), vh - dialSize - margin);

    setPos({ left, top, size: dialSize });
  }

  function openDial() {
    if (disabled) return;
    closeAllNumberPickers();
    setOpen(true);
    setCenterEdit(false);
    // Place on next frame after open so layout is ready.
    requestAnimationFrame(() => placeDial());
  }

  function toggleDial(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    if (open) closeDial();
    else openDial();
  }

  useEffect(() => {
    openClosers.add(closeDial);
    return () => {
      openClosers.delete(closeDial);
    };
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    placeDial();
    const onResize = () => placeDial();
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
    };
  }, [open, dialSize]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t)) return;
      if (dialRef.current?.contains(t)) return;
      closeDial();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDial();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!centerEdit) return;
    const id = window.setTimeout(() => {
      centerRef.current?.focus();
      centerRef.current?.select();
    }, 30);
    return () => window.clearTimeout(id);
  }, [centerEdit]);

  function openCenterInput(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setCenterText(display != null ? formatNum(display, decimals) : '');
    setCenterEdit(true);
  }

  function commitCenter() {
    const raw = centerText.trim().replace(',', '.');
    if (raw === '') {
      closeDial();
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    applyValue(n);
  }

  const dial =
    mounted &&
    open &&
    pos &&
    createPortal(
      <div
        ref={dialRef}
        id={listId}
        role="dialog"
        aria-label={`Pick ${unit}`}
        className="fixed z-[300]"
        style={{ left: pos.left, top: pos.top, width: pos.size, height: pos.size }}
      >
        <div
          className="relative h-full w-full rounded-full bg-bg shadow-2xl ring-2 ring-line"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="absolute inset-0 grid place-items-center">
            {centerEdit ? (
              <form
                className="flex w-[5rem] flex-col items-center gap-0.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  commitCenter();
                }}
              >
                <input
                  ref={centerRef}
                  type="text"
                  inputMode={decimals > 0 ? 'decimal' : 'numeric'}
                  aria-label={`Enter ${unit}`}
                  value={centerText}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCenterText(next);
                    const n = Number(next.trim().replace(',', '.'));
                    if (next.trim() !== '' && Number.isFinite(n)) {
                      setDisplay(roundTo(Math.min(max, Math.max(min, n)), decimals));
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setDisplay(value);
                      closeDial();
                    }
                  }}
                  className="num w-full rounded-lg bg-surface px-1 py-1.5 text-center text-sm font-semibold text-ink ring-2 ring-primary outline-none"
                />
                <button type="submit" className="text-[10px] font-semibold uppercase tracking-wide text-primary">
                  Done
                </button>
              </form>
            ) : (
              <div className="pointer-events-none grid h-14 w-14 place-items-center rounded-full bg-primary text-on-primary shadow-md">
                <span className="num text-lg font-bold leading-none tabular-nums">
                  {display != null ? formatNum(display, decimals) : '—'}
                </span>
                <span className="text-[9px] font-semibold uppercase tracking-wide opacity-90">{unit}</span>
              </div>
            )}
          </div>

          {numbers.map((n, i) => {
            const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
            const x = Math.cos(angle) * radius;
            const y = Math.sin(angle) * radius;
            const selected = display != null && Math.abs(display - n) < 1e-9;
            const label = formatNum(n, decimals);
            return (
              <button
                key={n}
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  applyValue(n);
                }}
                aria-label={`${label} ${unit}`}
                aria-pressed={selected}
                className={cn(
                  'num absolute grid h-9 min-w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full px-1',
                  'text-[13px] font-bold tabular-nums leading-none shadow-md ring-1',
                  'transition-[background-color,color,transform] duration-100 ease-out',
                  'hover:scale-110 hover:bg-primary hover:text-on-primary hover:ring-primary',
                  selected ? 'bg-primary text-on-primary ring-primary' : 'bg-surface text-ink ring-line',
                )}
                style={{
                  left: `calc(50% + ${x}px)`,
                  top: `calc(50% + ${y}px)`,
                }}
              >
                {label}
              </button>
            );
          })}

          {(() => {
            const i = numbers.length;
            const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
            const x = Math.cos(angle) * radius;
            const y = Math.sin(angle) * radius;
            return (
              <button
                type="button"
                tabIndex={-1}
                onClick={openCenterInput}
                aria-label={`Enter custom ${unit}`}
                className={cn(
                  'absolute grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full',
                  'text-base font-bold shadow-md ring-1',
                  'transition-[background-color,color,transform] duration-100 ease-out',
                  'hover:scale-110 hover:bg-primary hover:text-on-primary hover:ring-primary',
                  centerEdit ? 'bg-primary text-on-primary ring-primary' : 'bg-surface text-ink ring-line',
                )}
                style={{
                  left: `calc(50% + ${x}px)`,
                  top: `calc(50% + ${y}px)`,
                }}
              >
                +
              </button>
            );
          })()}
        </div>
      </div>,
      document.body,
    );

  return (
    <div ref={rootRef} className={cn('relative', disabled && 'pointer-events-none', className)}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-controls={listId}
        aria-expanded={open}
        aria-label={ariaLabel ?? `Select ${unit}`}
        disabled={disabled}
        onClick={toggleDial}
        className={cn(
          'num grid h-10 w-14 place-items-center rounded-xl bg-surface text-[15px] font-semibold ring-1 ring-line/70',
          'transition duration-200 ease-out sm:h-11 sm:w-16',
          open && 'scale-105 ring-primary',
          'focus-visible:ring-primary',
          disabled && 'bg-transparent ring-0',
        )}
      >
        {display != null ? formatNum(display, decimals) : '—'}
      </button>
      {dial}
    </div>
  );
}
