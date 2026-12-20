export interface PlaylistServer {
  name: string;
  url: string;
}

export interface PlaylistChannel {
  name: string;
  url: string;
  logo: string;
  group: string;
  alt: PlaylistServer[];
}

export const MAX_PLAYLIST_CHARS = 16_000_000;
export const MAX_PLAYLIST_CHANNELS = 30000;
export const MAX_SERVERS = 8;
export const ALL_DAYS_MASK = 127;

export const webUrl = (value: string): boolean => {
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
  let decoded = last;
  try {
    decoded = decodeURIComponent(last);
  } catch {
    decoded = last;
  }
  return decoded.replace(/\.(m3u8?|ts|mp4)$/i, '');
};

const clean = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

export const makeChannel = (
  name: string,
  url: string,
  logo: string,
  group: string,
  alt: PlaylistServer[] = [],
): PlaylistChannel | null => {
  const link = clean(url, 1000);
  if (!webUrl(link)) return null;
  const servers: PlaylistServer[] = [];
  for (const item of alt) {
    const next = clean(item.url, 1000);
    if (next && next !== link && webUrl(next) && !servers.some((entry) => entry.url === next)) {
      servers.push({ name: clean(item.name, 40), url: next });
    }
    if (servers.length >= MAX_SERVERS - 1) break;
  }
  const picture = clean(logo, 500);
  return {
    name: clean(name, 80) || fallbackName(link).slice(0, 80),
    url: link,
    logo: webUrl(picture) ? picture : '',
    group: clean(group, 60),
    alt: servers,
  };
};

const NAME_KEYS = ['name', 'title', 'channel', 'channel_name', 'channelname', 'label'];
const URL_KEYS = ['url', 'stream', 'stream_url', 'streamurl', 'link', 'src', 'source', 'file', 'play_url'];
const LOGO_KEYS = ['logo', 'icon', 'image', 'img', 'stream_icon', 'tvg_logo', 'thumbnail', 'poster'];
const GROUP_KEYS = ['group', 'category', 'category_name', 'group_title', 'cat', 'genre'];
const ALT_KEYS = ['servers', 'sources', 'urls', 'alt', 'backups', 'mirrors'];

const pick = (item: Record<string, unknown>, keys: string[]): unknown => {
  const lower = new Map<string, unknown>();
  for (const [key, value] of Object.entries(item)) lower.set(key.toLowerCase(), value);
  for (const key of keys) {
    const value = lower.get(key);
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
};

const altOf = (value: unknown): PlaylistServer[] => {
  if (!Array.isArray(value)) return [];
  const out: PlaylistServer[] = [];
  for (const entry of value) {
    if (typeof entry === 'string') out.push({ name: '', url: entry });
    else if (entry && typeof entry === 'object') {
      const record = entry as Record<string, unknown>;
      out.push({
        name: clean(pick(record, NAME_KEYS), 40),
        url: clean(pick(record, URL_KEYS), 1000),
      });
    }
  }
  return out;
};

const fromJson = (root: unknown): PlaylistChannel[] => {
  const channels: PlaylistChannel[] = [];
  const visit = (node: unknown, group: string, depth: number): void => {
    if (channels.length >= MAX_PLAYLIST_CHANNELS || depth > 6 || node === null) return;
    if (Array.isArray(node)) {
      for (const entry of node) visit(entry, group, depth + 1);
      return;
    }
    if (typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    const link = pick(record, URL_KEYS);
    if (typeof link === 'string') {
      const made = makeChannel(
        clean(pick(record, NAME_KEYS), 80),
        link,
        clean(pick(record, LOGO_KEYS), 500),
        clean(pick(record, GROUP_KEYS), 60) || group,
        altOf(pick(record, ALT_KEYS)),
      );
      if (made) channels.push(made);
      return;
    }
    for (const [key, value] of Object.entries(record)) {
      if (value && typeof value === 'object') {
        const label = Array.isArray(value) || !/^(categories|groups|channels|items|data|list)$/i.test(key) ? key : group;
        visit(value, /^(categories|groups|channels|items|data|list)$/i.test(key) ? group : label, depth + 1);
      }
    }
  };
  visit(root, '', 0);
  return channels;
};

const fromM3u = (source: string): { channels: PlaylistChannel[]; invalid: number } => {
  const channels: PlaylistChannel[] = [];
  let invalid = 0;
  let pending: { name: string; logo: string; group: string } | null = null;

  for (const raw of source.split(/\r?\n/)) {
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
    const made = makeChannel(info.name, line, info.logo, info.group);
    if (made) channels.push(made);
    if (channels.length >= MAX_PLAYLIST_CHANNELS) break;
  }

  return { channels, invalid };
};

export function parsePlaylist(source: string): { channels: PlaylistChannel[]; invalid: number } {
  const body = source.replace(/^\uFEFF/, '');
  const head = body.trimStart().charAt(0);
  if (head === '{' || head === '[') {
    try {
      return { channels: fromJson(JSON.parse(body)), invalid: 0 };
    } catch {
      return { channels: [], invalid: 0 };
    }
  }
  return fromM3u(body);
}

const URL_FINDER = /https?:\/\/[^\s"'<>\\|;,]+/gi;

export function looseParse(source: string): PlaylistChannel[] {
  const channels: PlaylistChannel[] = [];
  const seen = new Set<string>();
  let group = '';
  for (const raw of source.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const found = line.match(URL_FINDER);
    if (!found) {
      const heading = /^\[(.+)\]$/.exec(line) || /^#{1,3}\s*(.+)$/.exec(line) || /^(.{1,60}):$/.exec(line);
      if (heading) group = heading[1].trim().slice(0, 60);
      continue;
    }
    const link = found[0].replace(/[)\]}.]+$/, '');
    if (seen.has(link)) continue;
    const rest = line.replace(link, ' ');
    const parts = rest
      .split(/[,|;\t]|\s-\s|=/)
      .map((part) => part.replace(/https?:\/\/\S+/gi, '').replace(/^["'\s]+|["'\s]+$/g, ''))
      .filter(Boolean);
    const logoLink = found.find((item) => item !== link && /\.(png|jpe?g|webp|svg|gif)(\?|$)/i.test(item)) || '';
    const made = makeChannel(parts[0] || '', link, logoLink, group);
    if (made) {
      seen.add(link);
      channels.push(made);
    }
    if (channels.length >= MAX_PLAYLIST_CHANNELS) break;
  }
  if (!channels.length) {
    for (const link of source.match(URL_FINDER) || []) {
      const clean = link.replace(/[)\]}.]+$/, '');
      if (seen.has(clean)) continue;
      const made = makeChannel('', clean, '', '');
      if (made) {
        seen.add(clean);
        channels.push(made);
      }
      if (channels.length >= MAX_PLAYLIST_CHANNELS) break;
    }
  }
  return channels;
}

export function toM3u(channels: PlaylistChannel[]): string {
  const lines = ['#EXTM3U'];
  const quote = (value: string): string => value.replace(/"/g, "'");
  for (const channel of channels) {
    lines.push(
      `#EXTINF:-1 tvg-name="${quote(channel.name)}" tvg-logo="${quote(channel.logo)}" group-title="${quote(channel.group)}",${channel.name}`,
      channel.url,
    );
    channel.alt.forEach((server, index) => {
      lines.push(
        `#EXTINF:-1 tvg-name="${quote(channel.name)}" tvg-logo="${quote(channel.logo)}" group-title="${quote(channel.group)}",${channel.name} #${index + 2}`,
        server.url,
      );
    });
  }
  return `${lines.join('\n')}\n`;
}

export function toCategoriesJson(channels: PlaylistChannel[]): string {
  const categories: Record<string, Record<string, unknown>[]> = {};
  channels.forEach((channel, index) => {
    const key = channel.group || 'General';
    const entry: Record<string, unknown> = {
      name: channel.name,
      stream_id: index + 1,
      logo: channel.logo,
      url: channel.url,
    };
    if (channel.alt.length) entry.servers = channel.alt.map((item) => ({ name: item.name, url: item.url }));
    (categories[key] ||= []).push(entry);
  });
  return JSON.stringify(
    { total_categories: Object.keys(categories).length, total_channels: channels.length, categories },
    null,
    2,
  );
}
