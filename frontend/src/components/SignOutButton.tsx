'use client';

import { LogOut, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/lib/auth';
import { Button } from './ui';

/** Compact icon in the top bar — asks for confirmation before signing out. */
export function SignOutButton() {
  const { signOut } = useAuth();
  const router = useRouter();
  const [ask, setAsk] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  function confirmSignOut() {
    setAsk(false);
    signOut();
    router.replace('/login');
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAsk(true)}
        className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-soft hover:text-ink"
        aria-label="Sign out"
        title="Sign out"
      >
        <LogOut className="h-4 w-4" aria-hidden />
      </button>

      {mounted &&
        ask &&
        createPortal(
          <div
            className="fixed inset-0 z-[200] flex items-end justify-center bg-black/40 p-4 sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-labelledby="signout-title"
          >
            <button
              type="button"
              className="absolute inset-0 cursor-default"
              aria-label="Cancel"
              onClick={() => setAsk(false)}
            />
            <div className="relative w-full max-w-sm rounded-3xl bg-surface p-5 shadow-xl ring-1 ring-line/50">
              <div className="mb-3 flex items-start justify-between gap-2">
                <h2 id="signout-title" className="font-display text-lg font-semibold">
                  Sign out?
                </h2>
                <button
                  type="button"
                  onClick={() => setAsk(false)}
                  className="grid h-8 w-8 place-items-center rounded-full bg-soft"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-sm text-muted">You’ll need to sign in again to open your plan and workouts.</p>
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setAsk(false)}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={confirmSignOut}
                  icon={<LogOut className="h-4 w-4" aria-hidden />}
                >
                  Sign out
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
