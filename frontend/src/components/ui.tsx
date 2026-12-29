'use client';

import { Check, Loader2 } from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useDragControls,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  useEffect,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/haptics';
import { LogoMark } from './Logo';

/* ---------- Button ---------- */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary: 'btn-3d-primary text-on-primary hover:brightness-[1.06]',
  secondary: 'btn-3d-secondary text-ink hover:brightness-[1.02]',
  ghost: 'text-ink hover:bg-soft/80',
  danger: 'btn-3d-danger text-danger hover:brightness-[0.98]',
};
const SIZES: Record<Size, string> = {
  sm: 'h-9 px-4 text-sm',
  md: 'h-11 px-5 text-[15px]',
  lg: 'h-14 px-7 text-base',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  className,
  children,
  disabled,
  type = 'button',
  onPointerDown,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      onPointerDown={(e) => {
        if (variant === 'primary' || variant === 'danger') haptic();
        onPointerDown?.(e);
      }}
      className={cn(
        'pressable inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-semibold disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

/* ---------- Surfaces ---------- */

/**
 * Raised, lit card. `tilt` adds a pointer-driven 3D tilt with a moving specular glare
 * (mouse / pen only — touch gets a gentle press instead).
 */
export function Surface({
  className,
  children,
  tilt = false,
  style,
}: {
  className?: string;
  children: ReactNode;
  tilt?: boolean;
  style?: React.CSSProperties;
}) {
  const base = cn(
    'surface-3d relative rounded-[22px] p-3.5 transition-[background-color,box-shadow,opacity] duration-300 ease-out sm:rounded-[28px] sm:p-5',
    className,
  );
  if (tilt) return <TiltSurface className={base}>{children}</TiltSurface>;
  return <div className={base}>{children}</div>;
}

function TiltSurface({ className, children }: { className: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const sx = useSpring(px, { stiffness: 170, damping: 18, mass: 0.6 });
  const sy = useSpring(py, { stiffness: 170, damping: 18, mass: 0.6 });
  const rotateY = useTransform(sx, [0, 1], [-6, 6]);
  const rotateX = useTransform(sy, [0, 1], [5, -5]);
  const gx = useTransform(sx, (v) => `${v * 100}%`);
  const gy = useTransform(sy, (v) => `${v * 100}%`);
  const glare = useMotionTemplate`radial-gradient(circle at ${gx} ${gy}, rgb(255 255 255 / 0.16), transparent 55%)`;
  const glareOpacity = useMotionValue(0);
  const glareFade = useSpring(glareOpacity, { stiffness: 200, damping: 30 });

  function onMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (reduce || e.pointerType === 'touch') return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width);
    py.set((e.clientY - r.top) / r.height);
    glareOpacity.set(1);
  }
  function onLeave() {
    px.set(0.5);
    py.set(0.5);
    glareOpacity.set(0);
  }

  return (
    <motion.div
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      whileTap={reduce ? undefined : { scale: 0.99 }}
      style={reduce ? undefined : { rotateX, rotateY, transformPerspective: 1000 }}
      className={cn(className, 'will-change-transform [transform-style:preserve-3d]')}
    >
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit]"
        style={{ backgroundImage: glare, opacity: glareFade }}
      />
      <div className="relative">{children}</div>
    </motion.div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="tile-3d rounded-2xl px-3 py-2.5 sm:rounded-[20px] sm:p-4">
      <div className="num text-3d font-display text-2xl font-semibold leading-none tracking-tight sm:text-3xl">{value}</div>
      <div className="mt-1 text-xs text-muted sm:mt-2 sm:text-sm">{label}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3 sm:mb-5">
      <div className="min-w-0">
        <h1 className="truncate text-2xl font-bold leading-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-0.5 truncate text-sm text-muted sm:mt-1">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/* ---------- Form bits ---------- */

export const inputClass =
  'well-3d h-12 w-full rounded-2xl px-4 text-base text-ink ring-1 ring-transparent transition-[box-shadow,background-color] duration-200 placeholder:text-muted/70 focus:bg-surface focus:shadow-[var(--well),0_0_0_4px_rgb(var(--primary)/0.16)] focus:ring-primary disabled:opacity-60 aria-[invalid=true]:ring-danger aria-[invalid=true]:focus:ring-danger';

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="text-sm text-muted">{hint}</p>
      )}
    </div>
  );
}

export function Chip({
  selected,
  onClick,
  children,
  className,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => {
        haptic(6);
        onClick();
      }}
      className={cn(
        'pressable inline-flex h-11 items-center gap-2 rounded-full px-4 text-[15px] font-medium ring-1',
        selected
          ? 'bg-primary-soft text-ink shadow-elev-1 ring-primary'
          : 'well-3d text-ink ring-transparent hover:ring-line',
        className,
      )}
    >
      <AnimatePresence initial={false}>
        {selected && (
          <motion.span
            initial={{ scale: 0, width: 0 }}
            animate={{ scale: 1, width: 16 }}
            exit={{ scale: 0, width: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 28 }}
            className="inline-flex"
          >
            <Check className="h-4 w-4 text-primary" aria-hidden />
          </motion.span>
        )}
      </AnimatePresence>
      {children}
    </button>
  );
}

/** iOS-style segmented control with a sliding, raised thumb. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn('well-3d inline-flex rounded-full p-1', className)}>
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              if (!active) haptic(6);
              onChange(o.value);
            }}
            className={cn(
              'relative inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors',
              active ? 'text-ink' : 'text-muted hover:text-ink',
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                aria-hidden
                className="btn-3d-secondary absolute inset-0 rounded-full"
                transition={{ type: 'spring', stiffness: 520, damping: 38 }}
              />
            )}
            <span className="relative inline-flex items-center gap-1.5">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Feedback ---------- */

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-5 w-5 animate-spin text-primary', className)} aria-label="Loading" />;
}

/** Native-style splash: floating, lit app icon over the ambient background. */
export function FullPageSpinner() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <div className="flex flex-col items-center gap-5" role="status" aria-live="polite">
        <div className="relative [perspective:600px]">
          <span
            aria-hidden
            className="absolute -inset-6 animate-pulse rounded-full bg-primary/20 blur-2xl"
          />
          <motion.div
            initial={{ scale: 0.7, opacity: 0, rotateX: 25 }}
            animate={{ scale: 1, opacity: 1, rotateX: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            className="relative rounded-[22px] shadow-glow"
          >
            <LogoMark className="h-16 w-16" />
          </motion.div>
        </div>
        <div className="well-3d h-1 w-24 overflow-hidden rounded-full" aria-hidden>
          <motion.div
            className="h-full w-1/3 rounded-full bg-primary"
            animate={{ x: ['-100%', '300%'] }}
            transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
          />
        </div>
        <span className="sr-only">Loading</span>
      </div>
    </div>
  );
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const pct = Math.min(100, Math.max(0, value));
  return (
    <div
      className={cn('well-3d h-2.5 overflow-hidden rounded-full', className)}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <motion.div
        className="btn-3d-primary h-full rounded-full"
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ type: 'spring', stiffness: 120, damping: 20 }}
      />
    </div>
  );
}

export function Notice({ tone = 'error', children }: { tone?: 'error' | 'info'; children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-2xl px-4 py-3 text-sm shadow-elev-1',
        tone === 'error' ? 'bg-danger-soft text-danger' : 'bg-primary-soft text-ink',
      )}
    >
      {children}
    </motion.div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="surface-3d rounded-[28px] p-8 text-center">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-sm text-muted">{body}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

/* ---------- Sheet ---------- */

export function useIsDesktop(query = '(min-width: 640px)') {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(query);
    const update = () => setMatch(m.matches);
    update();
    m.addEventListener('change', update);
    return () => m.removeEventListener('change', update);
  }, [query]);
  return match;
}

/**
 * Bottom sheet on phones (springs up, drag the handle down to dismiss),
 * floating dialog on desktop.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(false);
  const desktop = useIsDesktop();
  const reduce = useReducedMotion();
  const drag = useDragControls();
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!mounted) return null;

  const hidden = reduce
    ? { opacity: 0 }
    : desktop
      ? { opacity: 0, scale: 0.94, y: 20 }
      : { y: '100%' };
  const shown = desktop || reduce ? { opacity: 1, scale: 1, y: 0 } : { y: 0 };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          key="sheet"
          className="fixed inset-0 z-[200] flex items-end justify-center sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.button
            type="button"
            aria-label="Close"
            className="absolute inset-0 bg-black/45 backdrop-blur-[3px]"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
          />
          <motion.div
            initial={hidden}
            animate={shown}
            exit={hidden}
            transition={{ type: 'spring', stiffness: 380, damping: 36, mass: 0.9 }}
            drag={desktop ? false : 'y'}
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.75 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 650) onClose();
            }}
            className="surface-3d relative flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] shadow-elev-3 sm:rounded-[28px]"
          >
            <div
              className="shrink-0 cursor-grab touch-none active:cursor-grabbing"
              onPointerDown={(e) => !desktop && drag.start(e)}
            >
              <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden>
                <span className="h-1.5 w-10 rounded-full bg-line" />
              </div>
              <h2 className="border-b border-line/40 px-5 pb-3 pt-3 text-xl font-semibold sm:px-6 sm:pt-6">{title}</h2>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
