'use client';

import { motion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Bars3D } from '@/components/Bars3D';
import { Logo } from '@/components/Logo';
import { FullPageSpinner } from '@/components/ui';
import { useAuth } from '@/lib/auth';

// A row of bars, tall and short like the reps of a set.
const BARS = [38, 64, 52, 88, 70, 120, 96, 140, 112, 84, 128, 100];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { me, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && me) router.replace(me.profile ? '/dashboard' : '/onboarding');
  }, [loading, me, router]);

  if (loading || me) return <FullPageSpinner />;

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="surface-3d relative m-3 hidden flex-col justify-between overflow-hidden rounded-[32px] p-12 lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_30%_20%,rgb(var(--primary)/0.22),transparent_70%),radial-gradient(60%_50%_at_90%_90%,rgb(var(--accent)/0.16),transparent_70%)]"
        />
        <Logo className="relative" />
        <div className="relative">
          <Bars3D heights={BARS} className="mb-14 mt-4" />
          <motion.h2
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 200, damping: 24, delay: 0.3 }}
            className="text-5xl font-semibold leading-[1.05]"
          >
            Your plan.
            <br />
            Your pace.
          </motion.h2>
          <ul className="mt-6 max-w-sm space-y-2 text-lg text-ink/80">
            {['Plans built from the equipment you have', 'Every set and rest time tracked', 'A coach that reviews your week'].map(
              (line, i) => (
                <motion.li
                  key={line}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ type: 'spring', stiffness: 220, damping: 26, delay: 0.45 + i * 0.08 }}
                >
                  {line}
                </motion.li>
              ),
            )}
          </ul>
        </div>
        <p className="relative text-sm text-muted">Made for steady progress, not perfect days.</p>
      </aside>

      <main className="flex items-center justify-center px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-[calc(1.5rem+env(safe-area-inset-top))]">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
          className="w-full max-w-sm"
        >
          <div className="mb-6 flex flex-col items-center gap-5 lg:hidden">
            <Logo />
            <Bars3D heights={BARS.slice(2, 10)} barWidth={16} gap={9} />
          </div>
          <div className="surface-3d rounded-[28px] p-5 sm:p-7">{children}</div>
        </motion.div>
      </main>
    </div>
  );
}
