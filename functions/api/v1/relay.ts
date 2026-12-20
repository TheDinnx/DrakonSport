import type { Env } from '../../core/env';
import { reply } from '../../core/http';
import { VISIBLE_SQL, visibleArgs } from '../../core/schedule';
import { allow, same, toHex } from '../../core/security';
import { currentUser } from '../../core/user-session';

const encoder = new TextEncoder();
const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|\[.*\]|0\.0\.0\.0|127\..*|10\..*|192\.168\..*|169\.254\..*|172\.(1[6-9]|2\d|3[01])\..*)$/i;

const sign = async (env: Env, value: string): Promise<string> => {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(`relay:${env.SESSION_PEPPER}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(value))).slice(0, 32);
};

const pack = (value: string): string =>
  btoa(String.fromCharCode(...encoder.encode(value)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const unpack = (value: string): string => {
  const raw = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(raw, (char) => char.charCodeAt(0)));
};

const publicTarget = (value: string): URL | null => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    if (PRIVATE_HOST.test(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
};

const wrap = async (env: Env, id: string, s: string, absolute: string): Promise<string> => {
  const token = pack(absolute);
  return `/api/v1/relay?id=${id}&s=${s}&u=${token}&g=${await sign(env, `${id}.${s}.${token}`)}`;
};

const rewrite = async (env: Env, id: string, s: string, body: string, base: string): Promise<string> => {
  const out: string[] = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      out.push(raw);
      continue;
    }
    if (line.startsWith('#')) {
      const matches = [...line.matchAll(/URI="([^"]+)"/g)];
      let next = line;
      for (const match of matches) {
        try {
          const target = publicTarget(new URL(match[1], base).href);
          if (target) next = next.replace(match[0], `URI="${await wrap(env, id, s, target.href)}"`);
        } catch {
          continue;
        }
      }
      out.push(next);
      continue;
    }
    try {
      const target = publicTarget(new URL(line, base).href);
      out.push(target ? await wrap(env, id, s, target.href) : line);
    } catch {
      out.push(line);
    }
  }
  return out.join('\n');
};

const mime = (path: string, given: string): string => {
  if (/\.ts($|\?)/i.test(path) && (!given || /octet-stream|text\/plain/i.test(given))) return 'video/mp2t';
  if (/\.mp4($|\?)/i.test(path) && !given) return 'video/mp4';
  return given || 'application/octet-stream';
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await currentUser(env, request);
    if (!user) return reply({ error: 'auth' }, 401);
    const params = new URL(request.url).searchParams;
    const id = params.get('id') || '';
    const s = params.get('s') || '0';
    if (!/^[0-9a-f]{16}$/.test(id) || !/^\d$/.test(s)) return reply({ error: 'bad_id' }, 400);
    if (!(await allow(env, `relay:${user.id}`, 2400, 60))) return reply({ error: 'too_many' }, 429);

    const row = await env.DB.prepare(
      `SELECT url, alt FROM channels WHERE id = ? AND ${VISIBLE_SQL}`,
    )
      .bind(id, ...visibleArgs(env))
      .first<{ url: string; alt: string }>();
    if (!row) return reply({ error: 'missing' }, 404);

    let alt: { url?: string }[] = [];
    try {
      const parsed = JSON.parse(row.alt);
      if (Array.isArray(parsed)) alt = parsed;
    } catch {
      alt = [];
    }
    const origin = [row.url, ...alt.map((entry) => entry.url || '')][Number(s)];
    let target = origin ? publicTarget(origin) : null;

    const packed = params.get('u');
    if (packed) {
      const proof = params.get('g') || '';
      if (!same(await sign(env, `${id}.${s}.${packed}`), proof)) return reply({ error: 'forbidden' }, 403);
      target = publicTarget(unpack(packed));
    }
    if (!target) return reply({ error: 'missing' }, 404);

    const headers: Record<string, string> = {
      'User-Agent': 'VLC/3.0.20 LibVLC/3.0.20',
      Accept: '*/*',
    };
    const range = request.headers.get('Range');
    if (range) headers.Range = range;

    const upstream = await fetch(target.href, { headers, redirect: 'follow', signal: request.signal });
    if (!upstream.ok && upstream.status !== 206) return reply({ error: 'upstream', status: upstream.status }, 502);

    const type = upstream.headers.get('Content-Type') || '';
    const finalUrl = upstream.url || target.href;
    const isManifest = /mpegurl/i.test(type) || /\.m3u8?($|\?)/i.test(new URL(finalUrl).pathname + new URL(finalUrl).search);
    if (isManifest) {
      const text = await upstream.text();
      if (text.length > 3_000_000) return reply({ error: 'too_large' }, 502);
      const body = text.trimStart().startsWith('#EXTM3U')
        ? await rewrite(env, id, s, text, finalUrl)
        : text;
      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.apple.mpegurl',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    const out = new Headers({
      'Content-Type': mime(new URL(finalUrl).pathname, type),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    for (const name of ['Content-Length', 'Content-Range', 'Accept-Ranges']) {
      const value = upstream.headers.get(name);
      if (value) out.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers: out });
  } catch {
    return reply({ error: 'internal' }, 500);
  }
};
