'use client';

import { CalendarDays, Dumbbell, House, Shield, TrendingUp, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { Logo } from './Logo';
import { PageFade } from './PageFade';
import { SignOutButton } from './SignOutButton';
import { ThemeToggle } from './ThemeToggle';

const BASE_NAV = [
  { href: '/dashboard', label: 'Home', icon: House },
  { href: '/plan', label: 'Plan', icon: CalendarDays },
  { href: '/exercises', label: 'Moves', icon: Dumbbell },
  // Coach / agent — hidden for now; re-enable when the agent is ready.
  // { href: '/coach', label: 'Coach', icon: Sparkles },
  { href: '/progress', label: 'Stats', icon: TrendingUp },
  { href: '/profile', label: 'You', icon: User },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { me } = useAuth();
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/');
  const nav = me?.user.isAdmin
    ? [...BASE_NAV.slice(0, -1), { href: '/admin', label: 'Admin', icon: Shield }, BASE_NAV[BASE_NAV.length - 1]]
    : BASE_NAV;

  return (
    <div className="min-h-dvh bg-bg lg:flex">
      <aside className="hidden border-r border-line/50 bg-surface/80 px-3 py-5 lg:fixed lg:inset-y-0 lg:flex lg:w-56 lg:flex-col">
        <Link href="/dashboard" className="px-2" aria-label="FitCoach home">
          <Logo />
        </Link>
        <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Main">
          {nav.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors duration-150',
                  active ? 'bg-primary-soft text-ink' : 'text-muted hover:bg-soft/80 hover:text-ink',
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0 opacity-90" aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="min-w-0 flex-1 lg:pl-56">
        <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-line/40 bg-bg/85 px-3 backdrop-blur-md sm:px-5 lg:px-8">
          <Link
            href="/dashboard"
            aria-label="FitCoach home"
            className="origin-left scale-90 lg:invisible lg:pointer-events-none"
          >
            <Logo />
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle compact />
            <SignOutButton />
          </div>
        </header>

        <main className="mx-auto w-full max-w-4xl px-3 py-4 pb-[5rem] sm:px-5 sm:py-6 lg:px-8 lg:py-8 lg:pb-10">
          <PageFade>{children}</PageFade>
        </main>
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line/40 bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <ul className={cn('grid', nav.length >= 6 ? 'grid-cols-6' : 'grid-cols-5')}>
          {nav.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  aria-label={label}
                  className={cn(
                    'relative flex h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold tracking-wide transition-colors duration-150',
                    active ? 'text-primary' : 'text-muted',
                  )}
                >
                  {active && (
                    <span
                      className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-primary"
                      aria-hidden
                    />
                  )}
                  <Icon className="h-[20px] w-[20px]" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
                  <span className={cn(active ? 'text-ink' : 'text-muted')}>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
