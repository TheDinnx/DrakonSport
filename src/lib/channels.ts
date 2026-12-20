import { useMemo } from 'react';
import type { Channel } from '../types';

export interface ChannelPayload {
  groups: string[];
  logos: string[];
  items: [string, string, number, number, number, number][];
}

export const toChannels = (payload: ChannelPayload | null): Channel[] => {
  if (!payload || !Array.isArray(payload.items)) return [];
  return payload.items.map(([id, name, group, logo, servers, expires]) => ({
    id,
    name,
    group: payload.groups[group] || '',
    logo: logo >= 0 ? payload.logos[logo] || '' : '',
    servers,
    expires,
  }));
};

export const useChannels = (payload: ChannelPayload | null): Channel[] =>
  useMemo(() => toChannels(payload), [payload]);

export const logoSrc = (url: string): string => {
  if (!url) return '';
  const bytes = new TextEncoder().encode(`~${url}`);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const token = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `/api/m/raw/${token}`;
};

const PREFS = 'drakon:watch';

export interface WatchPrefs {
  volume: number;
  muted: boolean;
  fit: 'fit' | 'fill' | 'stretch';
  last: string;
  group: string;
}

const base = (): WatchPrefs => ({
  volume: 0.8,
  muted: false,
  fit: 'fit',
  last: '',
  group: '',
});

export const readPrefs = (): WatchPrefs => {
  try {
    const raw = JSON.parse(window.localStorage.getItem(PREFS) || '{}') as Partial<WatchPrefs>;
    const out = base();
    if (typeof raw.volume === 'number' && raw.volume >= 0 && raw.volume <= 1) out.volume = raw.volume;
    if (typeof raw.muted === 'boolean') out.muted = raw.muted;
    if (raw.fit === 'fit' || raw.fit === 'fill' || raw.fit === 'stretch') out.fit = raw.fit;
    if (typeof raw.last === 'string') out.last = raw.last.slice(0, 40);
    if (typeof raw.group === 'string') out.group = raw.group.slice(0, 80);
    return out;
  } catch {
    return base();
  }
};

export const savePrefs = (patch: Partial<WatchPrefs>): void => {
  try {
    window.localStorage.setItem(PREFS, JSON.stringify({ ...readPrefs(), ...patch }));
  } catch {
    return;
  }
};
