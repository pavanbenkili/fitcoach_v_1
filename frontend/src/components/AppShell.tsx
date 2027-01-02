'use client';

import { CalendarDays, Dumbbell, House, Shield, TrendingUp, User, Users } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { actingStore } from '@/lib/acting';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { haptic } from '@/lib/haptics';
import { Logo } from './Logo';
import { TrainingBanner } from './TrainingBanner';
import { PageFade } from './PageFade';
import { SignOutButton } from './SignOutButton';
import { ThemeToggle } from './ThemeToggle';

const BASE_NAV = [
  { href: '/dashboard', label: 'Home', icon: House },
  { href: '/plan', label: 'Plan', icon: CalendarDays },
  { href: '/exercises', label: 'Library', icon: Dumbbell },
  // Coach / agent — hidden for now; re-enable when the agent is ready.
  // { href: '/coach', label: 'Coach', icon: Sparkles },
  { href: '/progress', label: 'Progress', icon: TrendingUp },
  { href: '/profile', label: 'Profile', icon: User },
];

const BUBBLE_SPRING = { type: 'spring', stiffness: 480, damping: 36, mass: 0.8 } as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { me, acting, stopActing } = useAuth();
  // Arriving on the Trainer page (tab, redirect or reload) ends editing a user. Only a change of page counts,
  // so "Plan & progress" can start editing while the Trainer page is still showing.
  useEffect(() => {
    if (pathname.replace(/\/$/, '') === '/trainer' && actingStore.get()) void stopActing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/');
  const extra = [
    ...(me?.user.isTrainer ? [{ href: '/trainer', label: 'Trainer', icon: Users }] : []),
    ...(me?.user.isAdmin ? [{ href: '/admin', label: 'Admin', icon: Shield }] : []),
  ];
  // While editing a user, show only their training pages and the way back.
  const nav = acting
    ? [...BASE_NAV.filter((n) => ['/plan', '/exercises', '/progress'].includes(n.href)), { href: '/trainer', label: 'Trainer', icon: Users }]
    : [...BASE_NAV.slice(0, -1), ...extra, BASE_NAV[BASE_NAV.length - 1]];
  const current = nav.findIndex((n) => isActive(n.href));

  /** Tabs to the right slide in from the right, tabs to the left from the left — like a native tab pager. */
  const directionTo = (index: number) =>
    current < 0 || index === current ? undefined : index > current ? ['nav-forward'] : ['nav-back'];

  return (
    <div className="min-h-dvh lg:flex">
      <aside
        style={{ viewTransitionName: 'side-nav' }}
        className="glass hidden px-3 py-5 lg:fixed lg:inset-y-3 lg:left-3 lg:flex lg:w-56 lg:flex-col lg:rounded-[28px]"
      >
        <Link href="/dashboard" className="px-2" aria-label="FitCoach home">
          <Logo />
        </Link>
        <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Main">
          {nav.map(({ href, label, icon: Icon }, i) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                transitionTypes={directionTo(i)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'pressable relative flex h-11 items-center gap-3 rounded-2xl px-3 text-sm font-medium',
                  active ? 'text-ink' : 'text-muted hover:bg-soft/70 hover:text-ink',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="side-pill"
                    aria-hidden
                    className="absolute inset-0 rounded-2xl bg-primary-soft shadow-elev-1"
                    transition={BUBBLE_SPRING}
                  />
                )}
                <Icon className={cn('relative h-[18px] w-[18px] shrink-0', active && 'text-primary')} aria-hidden />
                <span className="relative">{label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="min-w-0 flex-1 lg:pl-[15.5rem]">
        <header
          style={{ viewTransitionName: 'app-header' }}
          className="sticky top-0 z-30 flex h-[calc(3.25rem+env(safe-area-inset-top))] items-end justify-between border-b border-line/30 bg-bg/70 px-3 pb-1.5 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150 sm:px-5 lg:border-transparent lg:bg-transparent lg:px-8 lg:backdrop-blur-none"
        >
          <Link
            href="/dashboard"
            aria-label="FitCoach home"
            className="origin-left scale-90 lg:invisible lg:pointer-events-none"
          >
            <Logo />
          </Link>
          {(me?.user.isTrainer || acting) && (
            <span className="mr-auto self-center rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold tracking-wider text-black">
              TRAINER
            </span>
          )}
          <div className="flex items-center gap-1">
            <ThemeToggle compact />
            <SignOutButton />
          </div>
        </header>

        <main className="mx-auto w-full max-w-4xl px-3 py-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] sm:px-5 sm:py-6 lg:px-8 lg:py-8 lg:pb-10">
          <TrainingBanner />
          <PageFade key={`${acting?.id ?? 'me'}:${!!me?.trainingNow}`}>{children}</PageFade>
        </main>
      </div>

      {/* Floating glass dock (phones / tablets) */}
      <nav
        aria-label="Main"
        style={{ viewTransitionName: 'tab-bar' }}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        <ul className="forge-dock pointer-events-auto mx-auto flex max-w-lg overflow-x-auto rounded-[20px] px-1 py-1.5 scrollbar-none">
          {nav.map(({href,label,icon:Icon},i)=>{
            const active=isActive(href);
            return <li key={href} className="min-w-[62px] flex-1">
              <Link href={href} transitionTypes={directionTo(i)} onPointerDown={()=>!active&&haptic(8)}
                aria-current={active?'page':undefined} aria-label={label}
                className="forge-dock-link rounded-xl text-muted text-[10px] font-semibold">
                <span className="forge-dock-icon"><Icon className="h-6 w-6 shrink-0" strokeWidth={active?2.2:1.8} aria-hidden/></span>
                <span className="max-w-full truncate px-0.5">{label}</span>
              </Link>
            </li>
          })}
        </ul>
      </nav>
    </div>
  );
}
