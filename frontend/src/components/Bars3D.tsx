'use client';

import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/cn';

/**
 * Extruded 3D bar chart (pure CSS 3D transforms) — "the reps of a set".
 * Each bar has lit top, front and shaded side faces; bars spring up on mount
 * and the whole scene floats gently. Colors follow the active palette.
 */
export function Bars3D({
  heights = [38, 64, 52, 88, 70, 120, 96, 140, 112, 128],
  barWidth = 20,
  gap = 12,
  className,
}: {
  heights?: number[];
  barWidth?: number;
  gap?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const d = barWidth; // depth
  const max = Math.max(...heights);

  return (
    <div className={cn('[perspective:1100px]', className)} aria-hidden>
      <div
        className="relative mx-auto [transform-style:preserve-3d] motion-safe:animate-[float-y_6s_ease-in-out_infinite]"
        style={{ height: max + d, width: heights.length * (barWidth + gap) }}
      >
        <div
          className="absolute inset-x-0 bottom-0 flex items-end [transform-style:preserve-3d]"
          style={{ gap, transform: 'rotateX(-16deg) rotateY(-28deg)' }}
        >
          {/* Floor shadow */}
          <div
            className="absolute -bottom-3 left-[-10%] h-10 w-[120%] rounded-[50%] bg-black/30 blur-xl"
            style={{ transform: `translateZ(-${d}px)` }}
          />
          {heights.map((h, i) => {
            const t = i / Math.max(1, heights.length - 1);
            return (
              <motion.div
                key={i}
                className="relative shrink-0 [transform-style:preserve-3d]"
                style={{ width: barWidth }}
                initial={reduce ? { height: h } : { height: 0 }}
                animate={{ height: h }}
                transition={{ type: 'spring', stiffness: 120, damping: 14, delay: reduce ? 0 : 0.15 + i * 0.06 }}
              >
                {/* front */}
                <span
                  className="absolute inset-0 rounded-t-[5px] bg-primary"
                  style={{
                    transform: `translateZ(${d / 2}px)`,
                    opacity: 0.55 + t * 0.45,
                    backgroundImage:
                      'linear-gradient(180deg, rgb(255 255 255 / 0.28), rgb(255 255 255 / 0) 40%, rgb(0 0 0 / 0.12))',
                  }}
                />
                {/* side */}
                <span
                  className="absolute left-0 top-0 h-full bg-primary"
                  style={{
                    width: d,
                    transform: `rotateY(90deg) translateZ(${barWidth - d / 2}px)`,
                    opacity: 0.55 + t * 0.45,
                    backgroundImage: 'linear-gradient(180deg, rgb(0 0 0 / 0.28), rgb(0 0 0 / 0.42))',
                  }}
                />
                {/* top */}
                <span
                  className="absolute left-0 top-0 rounded-[3px] bg-primary"
                  style={{
                    width: barWidth,
                    height: d,
                    transform: `rotateX(90deg) translateZ(${d / 2}px)`,
                    opacity: 0.6 + t * 0.4,
                    backgroundImage: 'linear-gradient(0deg, rgb(255 255 255 / 0.42), rgb(255 255 255 / 0.2))',
                  }}
                />
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
