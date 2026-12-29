'use client';

import { useSyncExternalStore } from 'react';
import { useApp } from '@/store/app';

const never = () => () => {};
/** False on the server and in the first client render, so both agree. */
export const useMounted = () => useSyncExternalStore(never, () => true, () => false);

const clocks = new Map<number, { now: number; listeners: Set<() => void>; timer?: ReturnType<typeof setInterval> }>();
function clockFor(every: number) {
  if (!clocks.has(every)) clocks.set(every, { now: 0, listeners: new Set() });
  return clocks.get(every)!;
}
/** The current time, updated together everywhere it is used. Null until the page is live. */
export function useNow(every = 1000): number | null {
  return useSyncExternalStore(
    (listener) => {
      const c = clockFor(every);
      c.listeners.add(listener);
      c.timer ??= setInterval(() => { c.now = Date.now(); c.listeners.forEach((l) => l()); }, every);
      return () => {
        c.listeners.delete(listener);
        if (!c.listeners.size) { clearInterval(c.timer); c.timer = undefined; }
      };
    },
    () => {
      const c = clockFor(every);
      if (!c.timer || !c.now) c.now = Math.floor(Date.now() / every) * every;
      return c.now;
    },
    () => null,
  );
}

/** True once saved data has been read from this browser. */
export const useLoaded = () => useSyncExternalStore(useApp.persist.onFinishHydration, useApp.persist.hasHydrated, () => false);
