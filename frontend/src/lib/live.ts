'use client';

import { useEffect, useRef } from 'react';
import { API_URL, tokenStore } from './api';

/** One shared connection for the whole page. The server writes to it only when something changes. */
const listeners = new Set<() => void>();
let stop: (() => void) | null = null;

const tell = () => listeners.forEach((l) => l());

function connect() {
  let closed = false;
  let abort = new AbortController();
  let retry = 0;
  let wait = 1000;
  let heard = Date.now();

  async function open() {
    abort = new AbortController();
    heard = Date.now();
    try {
      const res = await fetch(`${API_URL}/live`, {
        headers: { Authorization: `Bearer ${tokenStore.get()}` },
        cache: 'no-store',
        signal: abort.signal,
      });
      if (res.status === 401 || res.status === 403) return;
      if (!res.ok || !res.body) throw new Error('no stream');
      wait = 1000;
      tell(); // catch up on anything missed while not connected
      const reader = res.body.getReader();
      const text = new TextDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        heard = Date.now();
        if (text.decode(value, { stream: true }).includes('data:')) tell();
      }
    } catch {
      /* lost the connection: try again below */
    }
    if (!closed) {
      retry = window.setTimeout(open, wait);
      wait = Math.min(wait * 2, 30_000);
    }
  }

  // The server writes at least every 25 s; silence means the connection is dead.
  const watchdog = window.setInterval(() => {
    if (Date.now() - heard > 60_000) abort.abort();
  }, 15_000);
  const onVisible = () => document.visibilityState === 'visible' && tell();
  document.addEventListener('visibilitychange', onVisible);
  void open();

  return () => {
    closed = true;
    abort.abort();
    window.clearTimeout(retry);
    window.clearInterval(watchdog);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

/** Runs `onChange` when the server reports a change (never on a fixed timer). */
export function useLive(onChange: () => void, enabled = true) {
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => {
    if (!enabled) return;
    const run = () => latest.current();
    listeners.add(run);
    stop ??= connect();
    return () => {
      listeners.delete(run);
      // Wait a moment, so moving between screens keeps the same connection.
      window.setTimeout(() => {
        if (!listeners.size) {
          stop?.();
          stop = null;
        }
      }, 500);
    };
  }, [enabled]);
}
