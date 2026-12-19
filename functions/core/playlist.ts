export interface PlaylistChannel {
  name: string;
  url: string;
  logo: string;
  group: string;
}

export const MAX_PLAYLIST_CHARS = 4_000_000;
export const MAX_PLAYLIST_CHANNELS = 3000;

const webUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

const attribute = (line: string, key: string): string => {
  const match = new RegExp(`${key}="([^"]*)"`, 'i').exec(line);
  return match ? match[1].trim() : '';
};

const titleComma = (line: string): number => {
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) return index;
  }
  return -1;
};

const fallbackName = (url: string): string => {
  const parsed = new URL(url);
  const last = parsed.pathname.split('/').filter(Boolean).pop() || parsed.hostname;
  return decodeURIComponent(last).replace(/\.(m3u8?|ts|mp4)$/i, '');
};

export function parsePlaylist(source: string): { channels: PlaylistChannel[]; invalid: number } {
  const channels: PlaylistChannel[] = [];
  let invalid = 0;
  let pending: { name: string; logo: string; group: string } | null = null;

  for (const raw of source.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    if (/^#EXTINF/i.test(line)) {
      const comma = titleComma(line);
      const title = comma >= 0 ? line.slice(comma + 1).trim() : '';
      pending = {
        name: title || attribute(line, 'tvg-name'),
        logo: attribute(line, 'tvg-logo'),
        group: attribute(line, 'group-title'),
      };
      continue;
    }

    if (/^#EXTGRP:/i.test(line)) {
      if (pending && !pending.group) pending.group = line.slice(8).trim();
      continue;
    }

    if (line.startsWith('#')) continue;

    if (!webUrl(line)) {
      invalid += 1;
      pending = null;
      continue;
    }

    const info = pending || { name: '', logo: '', group: '' };
    pending = null;
    channels.push({
      name: (info.name || fallbackName(line)).slice(0, 80),
      url: line.slice(0, 1000),
      logo: webUrl(info.logo) ? info.logo.slice(0, 500) : '',
      group: info.group.slice(0, 60),
    });
    if (channels.length >= MAX_PLAYLIST_CHANNELS) break;
  }

  return { channels, invalid };
}
