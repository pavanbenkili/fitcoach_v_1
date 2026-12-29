import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { API_URL, currentToken } from './api';

/** One shared connection. The server writes to it only when something changes. */
const listeners = new Set<() => void>();
let stop: (() => void) | null = null;
const tell = () => listeners.forEach((l) => l());

function connect() {
  let closed = false;
  let xhr: XMLHttpRequest | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let wait = 1000;
  let heard = Date.now();

  function open() {
    // React Native's fetch cannot read a stream; XMLHttpRequest hands over text as it arrives.
    const req = new XMLHttpRequest();
    xhr = req;
    let read = 0;
    heard = Date.now();
    req.open('GET', `${API_URL}/live`);
    req.setRequestHeader('Authorization', `Bearer ${currentToken()}`);
    req.onprogress = () => {
      const fresh = req.responseText.slice(read);
      const first = read === 0;
      read = req.responseText.length;
      heard = Date.now();
      wait = 1000;
      if (first || fresh.includes('data:')) tell(); // the first line also catches up on anything missed
      // The text only grows: start a new connection now and then to free it.
      if (read > 100_000) req.abort();
    };
    req.onloadend = () => {
      if (closed || req.status === 401 || req.status === 403) return;
      retry = setTimeout(open, wait);
      wait = Math.min(wait * 2, 30_000);
    };
    req.send();
  }

  // The server writes at least every 25 s; silence means the connection is dead.
  const watchdog = setInterval(() => {
    if (Date.now() - heard > 60_000) xhr?.abort();
  }, 15_000);
  const app = AppState.addEventListener('change', (s) => s === 'active' && tell());
  open();

  return () => {
    closed = true;
    xhr?.abort();
    clearTimeout(retry);
    clearInterval(watchdog);
    app.remove();
  };
}

/** Runs `onChange` when the server reports a change. */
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
      setTimeout(() => {
        if (!listeners.size) {
          stop?.();
          stop = null;
        }
      }, 500);
    };
  }, [enabled]);
}
