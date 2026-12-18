'use client';

import { cn } from '@/lib/cn';
import { Surface } from './ui';

/** Quiet placeholder block while data loads (no bouncey effects). */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn('skeleton-block rounded-xl bg-soft', className)}
      aria-hidden
    />
  );
}

export function SkeletonLine({ className }: { className?: string }) {
  return <Skeleton className={cn('h-3.5 w-full rounded-full', className)} />;
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-3 sm:space-y-5" role="status" aria-busy="true" aria-label="Loading home">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48 sm:h-9 sm:w-64" />
        <SkeletonLine className="w-28" />
      </div>
      <Surface className="space-y-3">
        <SkeletonLine className="w-16" />
        <Skeleton className="h-7 w-40" />
        <SkeletonLine className="w-36" />
        <div className="space-y-2 pt-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between gap-3 py-1">
              <SkeletonLine className="max-w-[12rem] flex-1" />
              <SkeletonLine className="w-16" />
            </div>
          ))}
        </div>
        <Skeleton className="mt-2 h-11 w-full rounded-full" />
      </Surface>
      <Surface className="space-y-3">
        <div className="flex justify-between">
          <Skeleton className="h-5 w-24" />
          <SkeletonLine className="w-10" />
        </div>
        <Skeleton className="h-2 w-full rounded-full" />
        <div className="grid grid-cols-7 gap-1 pt-1">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <SkeletonLine className="w-6" />
              <Skeleton className="h-8 w-8 rounded-full sm:h-9 sm:w-9" />
            </div>
          ))}
        </div>
      </Surface>
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Surface key={i} className="space-y-2">
            <SkeletonLine className="w-16" />
            <Skeleton className="h-7 w-12" />
          </Surface>
        ))}
      </div>
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function PlanSkeleton() {
  return (
    <div className="space-y-3 sm:space-y-4" role="status" aria-busy="true" aria-label="Loading plan">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-36 sm:h-8 sm:w-44" />
          <SkeletonLine className="w-40" />
        </div>
        <Skeleton className="h-9 w-9 rounded-full" />
      </div>
      {Array.from({ length: 3 }).map((_, i) => (
        <Surface key={i} className="overflow-hidden p-0">
          <div className="flex items-start gap-3 px-3 py-3 sm:px-4 sm:py-4">
            <Skeleton className="h-11 w-11 rounded-xl sm:h-12 sm:w-12" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-40" />
              <SkeletonLine className="w-28" />
              <SkeletonLine className="w-36" />
            </div>
            <Skeleton className="h-9 w-9 rounded-full" />
          </div>
          <div className="space-y-2 border-t border-line/50 px-3 py-3">
            {Array.from({ length: 4 }).map((_, j) => (
              <div key={j} className="flex gap-2">
                <SkeletonLine className="w-6" />
                <SkeletonLine className="flex-1" />
                <SkeletonLine className="w-12" />
                <SkeletonLine className="w-10" />
              </div>
            ))}
          </div>
        </Surface>
      ))}
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function ProgressSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-label="Loading progress">
      <div className="space-y-2">
        <Skeleton className="h-8 w-36" />
        <SkeletonLine className="w-52" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Surface key={i} className="space-y-2">
            <SkeletonLine className="w-16" />
            <Skeleton className="h-7 w-14" />
          </Surface>
        ))}
      </div>
      <Surface className="space-y-3">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </Surface>
      <Surface className="space-y-3">
        <Skeleton className="h-5 w-32" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0 flex-1 space-y-1.5">
              <SkeletonLine className="w-40" />
              <SkeletonLine className="w-24" />
            </div>
            <Skeleton className="h-6 w-14" />
          </div>
        ))}
      </Surface>
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function AdminSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading admin">
      <div className="space-y-2">
        <Skeleton className="h-8 w-28" />
        <SkeletonLine className="w-48" />
      </div>
      <Skeleton className="h-11 w-full rounded-full" />
      {Array.from({ length: 4 }).map((_, i) => (
        <Surface key={i} className="flex items-center gap-3 p-3 sm:p-4">
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-5 w-32" />
            <SkeletonLine className="w-44" />
          </div>
          <div className="flex gap-1.5">
            <Skeleton className="h-9 w-9 rounded-full" />
            <Skeleton className="h-9 w-9 rounded-full" />
            <Skeleton className="h-9 w-9 rounded-full" />
          </div>
        </Surface>
      ))}
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function ExercisesSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-busy="true" aria-label="Loading exercises">
      <div className="space-y-2">
        <Skeleton className="h-8 w-36" />
        <SkeletonLine className="w-56" />
      </div>
      <Skeleton className="h-12 w-full rounded-xl" />
      <Skeleton className="h-10 w-48 rounded-full" />
      {Array.from({ length: 3 }).map((_, i) => (
        <Surface key={i} className="space-y-3">
          <Skeleton className="h-5 w-28" />
          {Array.from({ length: 3 }).map((_, j) => (
            <div key={j} className="flex items-center justify-between gap-3 py-1">
              <SkeletonLine className="w-40" />
              <SkeletonLine className="w-16" />
            </div>
          ))}
        </Surface>
      ))}
      <span className="sr-only">Loading</span>
    </div>
  );
}
