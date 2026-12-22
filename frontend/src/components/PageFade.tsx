'use client';

import { motion, useReducedMotion } from 'motion/react';
import { usePathname } from 'next/navigation';
import { useEffect, ViewTransition, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { closeAllNumberPickers } from './CircularRepPicker';

/**
 * Route transitions powered by the browser View Transitions API (React <ViewTransition>).
 * Tab links tag navigations as nav-forward / nav-back for directional slides; anything else
 * gets a shallow push. Header and tab bar are anchored in CSS (globals.css).
 * Browsers without support simply swap pages instantly.
 */
export function PageFade({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    closeAllNumberPickers();
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <ViewTransition
      key={pathname}
      enter={{ 'nav-forward': 'nav-forward', 'nav-back': 'nav-back', default: 'page-push' }}
      exit={{ 'nav-forward': 'nav-forward', 'nav-back': 'nav-back', default: 'page-push' }}
      default="none"
    >
      <div className="min-h-[50dvh]">{children}</div>
    </ViewTransition>
  );
}

/** Skeleton → real content: content settles up into place. */
export function ContentFade({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      className={cn(className)}
    >
      {children}
    </motion.div>
  );
}
