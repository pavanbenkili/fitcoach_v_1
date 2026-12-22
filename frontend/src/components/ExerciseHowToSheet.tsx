'use client';

import { CircleHelp, Play, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { capitalize } from '@/lib/format';
import type { Exercise } from '@/lib/types';
import { cn } from '@/lib/cn';

type PreviewExercise = Pick<
  Exercise,
  'name' | 'muscle' | 'equipment' | 'difficulty' | 'gifUrl' | 'howTo' | 'weighted' | 'type'
>;

/** Full-screen sheet: GIF demo + step-by-step cues. */
export function ExerciseHowToSheet({
  exercise,
  open,
  onClose,
}: {
  exercise: PreviewExercise | null;
  open: boolean;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [gifFailed, setGifFailed] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    setGifFailed(false);
  }, [exercise?.name, exercise?.gifUrl]);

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

  if (!open || !mounted || !exercise) return null;

  const steps = exercise.howTo?.length
    ? exercise.howTo
    : ['Set up carefully, brace your core, and move with control through a full range.'];
  const showGif = !!exercise.gifUrl && !gifFailed;

  return createPortal(
    <div
      className="fixed inset-0 z-[190] flex flex-col justify-end bg-black/50 backdrop-blur-[3px] sm:items-center sm:justify-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="howto-title"
    >
      <button type="button" className="absolute inset-0 cursor-default" aria-label="Close" onClick={onClose} />
      <div className="relative flex max-h-[92dvh] w-full flex-col overflow-hidden surface-3d rounded-t-[28px] shadow-elev-3 sm:max-w-lg sm:rounded-[28px]">
        <div className="flex items-start justify-between gap-3 border-b border-line/50 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">How to perform</p>
            <h2 id="howto-title" className="truncate font-display text-lg font-semibold sm:text-xl">
              {exercise.name}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {capitalize(exercise.muscle)}
              {exercise.equipment?.length
                ? ` · ${exercise.equipment.map((k) => k.replace(/_/g, ' ')).join(', ')}`
                : ''}
              {exercise.difficulty ? ` · ${capitalize(exercise.difficulty)}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-soft"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="bg-soft/60 px-4 py-4 sm:px-5">
            {showGif ? (
              <img
                src={exercise.gifUrl!}
                alt={`${exercise.name} demonstration`}
                className="mx-auto max-h-64 w-full rounded-2xl bg-bg object-contain ring-1 ring-line/40"
                onError={() => setGifFailed(true)}
              />
            ) : (
              <div className="flex h-48 flex-col items-center justify-center gap-2 rounded-2xl bg-bg ring-1 ring-line/40">
                <Play className="h-8 w-8 text-muted" aria-hidden />
                <p className="px-4 text-center text-sm text-muted">
                  Demo GIF unavailable — follow the steps below.
                </p>
              </div>
            )}
            <p className="mt-2 text-center text-[11px] text-muted">
              Watch the loop, then match the form in your sets.
            </p>
          </div>

          <ol className="space-y-3 px-4 py-4 sm:px-5">
            {steps.map((step, i) => (
              <li key={i} className="flex gap-3">
                <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-ink">
                  {i + 1}
                </span>
                <p className="pt-0.5 text-sm leading-relaxed text-ink">{step.replace(/^Step:\s*\d+\s*/i, '')}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Compact control that opens the how-to sheet. */
export function HowToButton({
  onClick,
  className,
  label = 'How to',
}: {
  onClick: () => void;
  className?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-primary ring-1 ring-primary/25 transition hover:bg-primary-soft',
        className,
      )}
      aria-label="How to perform this exercise"
    >
      <CircleHelp className="h-3.5 w-3.5" aria-hidden />
      {label}
    </button>
  );
}
