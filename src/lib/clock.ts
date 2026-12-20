import { useSyncExternalStore } from 'react';

let offset = 0;

export const serverNow = (): number => Date.now() + offset;

export async function syncClock(): Promise<void> {
  let best: { rtt: number; skew: number } | null = null;
  for (let index = 0; index < 3; index += 1) {
    const sent = Date.now();
    try {
      const response = await fetch(`/api/v1/time?x=${sent}-${index}`, { cache: 'no-store' });
      if (!response.ok) continue;
      const body = (await response.json()) as { now?: number };
      const received = Date.now();
      if (typeof body.now !== 'number') continue;
      const rtt = received - sent;
      const skew = body.now + rtt / 2 - received;
      if (!best || rtt < best.rtt) best = { rtt, skew };
    } catch {
      continue;
    }
  }
  if (best) offset = Math.round(best.skew);
}

interface Store {
  listeners: Set<() => void>;
  value: number;
  timer: number;
  step: number;
}

const make = (step: number): Store => ({ listeners: new Set(), value: serverNow(), timer: 0, step });

const fast = make(1000);
const slow = make(15000);

const arm = (store: Store): void => {
  window.clearTimeout(store.timer);
  if (store.listeners.size === 0) return;
  const wait = store.step - (serverNow() % store.step) + 4;
  store.timer = window.setTimeout(() => {
    store.value = serverNow();
    for (const listener of store.listeners) listener();
    arm(store);
  }, wait);
};

const subscribeTo =
  (store: Store) =>
  (listener: () => void): (() => void) => {
    store.listeners.add(listener);
    store.value = serverNow();
    if (store.listeners.size === 1) arm(store);
    return () => {
      store.listeners.delete(listener);
      if (store.listeners.size === 0) window.clearTimeout(store.timer);
    };
  };

const subscribeFast = subscribeTo(fast);
const subscribeSlow = subscribeTo(slow);
const snapFast = (): number => fast.value;
const snapSlow = (): number => slow.value;

export const useNow = (precise: boolean): number =>
  useSyncExternalStore(precise ? subscribeFast : subscribeSlow, precise ? snapFast : snapSlow);

export const COUNTDOWN_WINDOW = 45 * 60000;

export const clockText = (ms: number): string => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

export const startClock = (): void => {
  void syncClock();
  window.setInterval(() => void syncClock(), 5 * 60000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void syncClock();
  });
};
