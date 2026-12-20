import { useSyncExternalStore } from 'react';
import type { Fixture } from '../types';

export interface ChannelSnap {
  id: string;
  name: string;
  group: string;
  logo: string;
}

export interface MatchSnap {
  id: number;
  home: string;
  away: string;
  league: string;
  start: string | null;
  sport: number;
}

export interface Favorites {
  channels: ChannelSnap[];
  matches: MatchSnap[];
}

const KEY = 'drakon:favorites';
const EVENT = 'drakon:favorites-changed';
const EMPTY: Favorites = { channels: [], matches: [] };

let cache: Favorites = EMPTY;
let raw = '';

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max) : '';

const read = (): Favorites => {
  let stored = '';
  try {
    stored = window.localStorage.getItem(KEY) || '';
  } catch {
    return cache;
  }
  if (stored === raw) return cache;
  raw = stored;
  try {
    const parsed = JSON.parse(stored || '{}') as Partial<Favorites>;
    const channels = Array.isArray(parsed.channels)
      ? parsed.channels
          .filter((item) => item && typeof item.id === 'string')
          .slice(0, 1000)
          .map((item) => ({
            id: text(item.id, 40),
            name: text(item.name, 80),
            group: text(item.group, 60),
            logo: text(item.logo, 500),
          }))
      : [];
    const matches = Array.isArray(parsed.matches)
      ? parsed.matches
          .filter((item) => item && Number.isFinite(Number(item.id)))
          .slice(0, 300)
          .map((item) => ({
            id: Number(item.id),
            home: text(item.home, 60),
            away: text(item.away, 60),
            league: text(item.league, 80),
            start: typeof item.start === 'string' ? item.start : null,
            sport: Number(item.sport) || 1,
          }))
      : [];
    cache = { channels, matches };
  } catch {
    cache = EMPTY;
  }
  return cache;
};

const write = (next: Favorites): void => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(EVENT));
};

const subscribe = (notify: () => void): (() => void) => {
  window.addEventListener(EVENT, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(EVENT, notify);
    window.removeEventListener('storage', notify);
  };
};

export const useFavorites = (): Favorites => useSyncExternalStore(subscribe, read, () => EMPTY);

export const setChannelsFavorite = (items: ChannelSnap[], on: boolean): void => {
  const now = read();
  const ids = new Set(items.map((item) => item.id));
  const kept = now.channels.filter((item) => !ids.has(item.id));
  write({ ...now, channels: on ? [...items, ...kept].slice(0, 1000) : kept });
};

export const toggleChannelFavorite = (item: ChannelSnap): void => {
  const now = read();
  setChannelsFavorite([item], !now.channels.some((entry) => entry.id === item.id));
};

export const snapOf = (game: Fixture): MatchSnap => ({
  id: game.id,
  home: game.home.name,
  away: game.away.name,
  league: game.league,
  start: game.start,
  sport: game.sport,
});

export const toggleMatchFavorite = (item: MatchSnap): void => {
  const now = read();
  const has = now.matches.some((entry) => entry.id === item.id);
  write({
    ...now,
    matches: has ? now.matches.filter((entry) => entry.id !== item.id) : [item, ...now.matches].slice(0, 300),
  });
};

export const removeMatchFavorite = (id: number): void => {
  const now = read();
  write({ ...now, matches: now.matches.filter((entry) => entry.id !== id) });
};

export const clearFavorites = (kind: 'channels' | 'matches'): void => {
  const now = read();
  write({ ...now, [kind]: [] });
};
