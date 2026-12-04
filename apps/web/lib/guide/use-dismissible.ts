'use client';

import { useCallback, useSyncExternalStore } from 'react';

const PREFIX = 'leadpilot.guide.';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function read(key: string): boolean {
  try {
    return window.localStorage.getItem(PREFIX + key) === 'hidden';
  } catch {
    // Storage blocked (private mode, policy): the guide simply shows again next time.
    return false;
  }
}

function write(key: string, hidden: boolean) {
  try {
    if (hidden) window.localStorage.setItem(PREFIX + key, 'hidden');
    else window.localStorage.removeItem(PREFIX + key);
  } catch {
    // Same as above: nothing to do.
  }
  listeners.forEach((listener) => listener());
}

/**
 * A guide the person can hide and bring back, remembered in this browser. On the server and during
 * hydration it reports `undefined` (not yet known), so nothing flashes in and out.
 *
 *   const guide = useDismissible('quick-start');
 *   if (guide.hidden === false) return <Guide onClose={guide.hide} />;
 */
export function useDismissible(key: string) {
  const hidden = useSyncExternalStore<boolean | undefined>(
    subscribe,
    () => read(key),
    () => undefined,
  );
  const hide = useCallback(() => write(key, true), [key]);
  const show = useCallback(() => write(key, false), [key]);
  return { hidden, hide, show };
}
