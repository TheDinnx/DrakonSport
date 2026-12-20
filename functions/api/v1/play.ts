import type { Env } from '../../core/env';
import { clientIp, reply } from '../../core/http';
import { VISIBLE_SQL, visibleArgs } from '../../core/schedule';
import { allow } from '../../core/security';
import { currentUser } from '../../core/user-session';

interface Alt {
  name?: string;
  url?: string;
}

const parseAlt = (raw: string): Alt[] => {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const kindOf = (value: string): 'hls' | 'file' | 'ts' => {
  let path = '';
  try {
    path = new URL(value).pathname.toLowerCase();
  } catch {
    path = '';
  }
  if (/\.m3u8?$/.test(path)) return 'hls';
  if (/\.(mp4|webm|ogg|ogv|mp3|aac|m4a|mov)$/.test(path)) return 'file';
  return 'ts';
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await currentUser(env, request);
    if (!user) return reply({ error: 'auth' }, 401);
    const id = new URL(request.url).searchParams.get('id') || '';
    if (!/^[0-9a-f]{16}$/.test(id)) return reply({ error: 'bad_id' }, 400);
    if (!(await allow(env, `play:${user.id}:${clientIp(request)}`, 120, 60))) {
      return reply({ error: 'too_many' }, 429);
    }
    const row = await env.DB.prepare(
      `SELECT name, url, alt, expires FROM channels WHERE id = ? AND ${VISIBLE_SQL}`,
    )
      .bind(id, ...visibleArgs(env))
      .first<{ name: string; url: string; alt: string; expires: number }>();
    if (!row) return reply({ error: 'missing' }, 404);
    const list = [{ name: '', url: row.url }, ...parseAlt(row.alt)].filter(
      (entry): entry is { name: string; url: string } => typeof entry.url === 'string' && entry.url.length > 0,
    );
    const servers = list.map((entry, index) => ({
      index,
      name: entry.name || '',
      kind: kindOf(entry.url),
      url: entry.url.startsWith('https://') ? entry.url : '',
      relay: `/api/v1/relay?id=${id}&s=${index}`,
    }));
    return reply({ name: row.name, expires: row.expires, servers });
  } catch {
    return reply({ error: 'internal' }, 500);
  }
};
