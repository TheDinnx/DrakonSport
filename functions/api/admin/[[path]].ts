import type { Env } from '../../core/env';
import { readJson, reply, sameOrigin, text } from '../../core/http';
import { randomHex } from '../../core/security';
import { currentAdmin } from '../../core/admin-session';
import {
  ALL_DAYS_MASK,
  MAX_PLAYLIST_CHARS,
  makeChannel,
  parsePlaylist,
  webUrl,
  type PlaylistChannel,
  type PlaylistServer,
} from '../../core/playlist';

interface ChannelRow {
  id: string;
  name: string;
  url: string;
  logo: string;
  grp: string;
  sort: number;
  enabled: number;
  alt: string;
  expires: number;
  days: number;
}

const fail = (status: number, code: string): Response => reply({ error: code }, status);

interface UserRow {
  id: string;
  email: string;
  name: string;
  provider: string;
  verified: number;
  created: number;
  last_login: number;
}

async function users(request: Request, env: Env, id: string | undefined): Promise<Response> {
  if (request.method === 'GET') {
    const now = Math.floor(Date.now() / 1000);
    const { results } = await env.DB.prepare(
      'SELECT id, email, name, provider, verified, created, last_login FROM users ORDER BY created DESC LIMIT 1000',
    ).all<UserRow>();
    const grouped = await env.DB.prepare(
      'SELECT provider, COUNT(*) AS n FROM users GROUP BY provider',
    ).all<{ provider: string; n: number }>();
    const online = await env.DB.prepare(
      'SELECT COUNT(DISTINCT user_id) AS n FROM sessions WHERE expires > ?',
    )
      .bind(now)
      .first<{ n: number }>();
    const byProvider: Record<string, number> = { email: 0, github: 0, google: 0 };
    for (const row of grouped.results) byProvider[row.provider] = row.n;
    return reply({
      total: Object.values(byProvider).reduce((sum, n) => sum + n, 0),
      byProvider,
      signedIn: online?.n || 0,
      users: results.map((row) => ({
        id: row.id,
        email: row.email,
        name: row.name,
        provider: row.provider,
        verified: row.verified === 1,
        created: row.created,
        lastLogin: row.last_login,
      })),
    });
  }
  if (!sameOrigin(request)) return fail(403, 'origin');
  if (request.method === 'DELETE' && id) {
    const row = await env.DB.prepare('SELECT email FROM users WHERE id = ?')
      .bind(id)
      .first<{ email: string }>();
    if (!row) return fail(404, 'missing');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
      env.DB.prepare('DELETE FROM codes WHERE email = ?').bind(row.email),
      env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id),
    ]);
    return reply({ ok: true });
  }
  return fail(405, 'method');
}

const dayMask = (value: unknown): number => {
  const number = Math.trunc(Number(value));
  return Number.isFinite(number) && number >= 1 && number <= 127 ? number : ALL_DAYS_MASK;
};

const duration = (value: unknown): number | null => {
  if (value === undefined || value === null || value === '') return null;
  const number = Math.trunc(Number(value));
  if (!Number.isFinite(number) || number < 0 || number > 3650) return null;
  return number;
};

const expiryFrom = (days: number | null): number | null => {
  if (days === null) return null;
  return days === 0 ? 0 : Math.floor(Date.now() / 1000) + days * 86400;
};

const serversOf = (value: unknown): PlaylistServer[] => {
  if (!Array.isArray(value)) return [];
  const out: PlaylistServer[] = [];
  for (const entry of value.slice(0, 12)) {
    if (typeof entry === 'string') out.push({ name: '', url: entry });
    else if (entry && typeof entry === 'object') {
      const record = entry as Record<string, unknown>;
      out.push({ name: text(record.name, 40), url: text(record.url, 1000) });
    }
  }
  return out;
};

const like = (value: string): string => `%${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;

const altJson = (list: PlaylistServer[], primary: string): string =>
  JSON.stringify(list.filter((item) => webUrl(item.url) && item.url !== primary).slice(0, 7));

async function listChannels(url: URL, env: Env): Promise<Response> {
  const q = text(url.searchParams.get('q'), 80);
  const group = url.searchParams.get('group');
  const state = url.searchParams.get('state') || 'all';
  const offset = Math.max(0, Math.trunc(Number(url.searchParams.get('offset')) || 0));
  const limit = Math.min(200, Math.max(1, Math.trunc(Number(url.searchParams.get('limit')) || 100)));
  const now = Math.floor(Date.now() / 1000);
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (q) {
    where.push("(name LIKE ? ESCAPE '\\' OR url LIKE ? ESCAPE '\\')");
    args.push(like(q), like(q));
  }
  if (group !== null) {
    where.push('grp = ?');
    args.push(group);
  }
  if (state === 'expired') {
    where.push('expires > 0 AND expires <= ?');
    args.push(now);
  } else if (state === 'hidden') {
    where.push('enabled = 0');
  } else if (state === 'active') {
    where.push('enabled = 1 AND (expires = 0 OR expires > ?)');
    args.push(now);
  } else if (state === 'timed') {
    where.push('expires > ?');
    args.push(now);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = await env.DB.prepare(`SELECT COUNT(*) AS n FROM channels ${clause}`)
    .bind(...args)
    .first<{ n: number }>();
  const { results } = await env.DB.prepare(
    `SELECT id, name, url, logo, grp, sort, enabled, alt, expires, days FROM channels ${clause} ORDER BY sort, name LIMIT ? OFFSET ?`,
  )
    .bind(...args, limit, offset)
    .all<ChannelRow>();
  const groups = await env.DB.prepare(
    'SELECT grp, COUNT(*) AS n FROM channels GROUP BY grp ORDER BY n DESC, grp LIMIT 800',
  ).all<{ grp: string; n: number }>();
  const stats = await env.DB.prepare(
    'SELECT COUNT(*) AS total, SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END) AS shown, SUM(CASE WHEN expires > 0 AND expires <= ? THEN 1 ELSE 0 END) AS expired, SUM(CASE WHEN expires > ? THEN 1 ELSE 0 END) AS timed FROM channels',
  )
    .bind(now, now)
    .first<{ total: number; shown: number | null; expired: number | null; timed: number | null }>();
  return reply({
    total: total?.n || 0,
    stats: {
      total: stats?.total || 0,
      shown: stats?.shown || 0,
      expired: stats?.expired || 0,
      timed: stats?.timed || 0,
    },
    groups: groups.results.map((row) => ({ name: row.grp, count: row.n })),
    channels: results.map((r) => {
      let servers: PlaylistServer[] = [];
      try {
        servers = serversOf(JSON.parse(r.alt));
      } catch {
        servers = [];
      }
      return {
        id: r.id,
        name: r.name,
        url: r.url,
        logo: r.logo,
        group: r.grp,
        sort: r.sort,
        enabled: r.enabled === 1,
        servers,
        expires: r.expires,
        days: r.days,
      };
    }),
  });
}

async function importChannels(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body) return fail(400, 'invalid');
  let channels: PlaylistChannel[] = [];
  let invalid = 0;
  if (Array.isArray(body.channels)) {
    for (const entry of body.channels.slice(0, 600)) {
      if (!entry || typeof entry !== 'object') {
        invalid += 1;
        continue;
      }
      const record = entry as Record<string, unknown>;
      const made = makeChannel(
        text(record.name, 80),
        text(record.url, 1000),
        text(record.logo, 500),
        text(record.group, 60),
        serversOf(record.alt),
      );
      if (made) channels.push(made);
      else invalid += 1;
    }
  } else if (typeof body.playlist === 'string') {
    if (!body.playlist || body.playlist.length > MAX_PLAYLIST_CHARS) return fail(400, 'invalid');
    const parsed = parsePlaylist(body.playlist);
    channels = parsed.channels.slice(0, 600);
    invalid = parsed.invalid;
  }
  if (!channels.length && body.replace !== true) return fail(400, 'empty_playlist');

  const now = Math.floor(Date.now() / 1000);
  const expires = expiryFrom(duration(body.durationDays)) || 0;
  const days = dayMask(body.days);
  const top = await env.DB.prepare('SELECT COALESCE(MAX(sort), -1) + 1 AS next FROM channels').first<{
    next: number;
  }>();
  let base = body.replace === true ? 0 : top?.next || 0;
  const insert = env.DB.prepare(
    `INSERT INTO channels (id, name, url, logo, grp, sort, enabled, created, alt, expires, days)
     SELECT ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM channels WHERE url = ?)`,
  );
  const statements: D1PreparedStatement[] = [];
  if (body.replace === true) statements.push(env.DB.prepare('DELETE FROM channels'));
  for (const channel of channels) {
    statements.push(
      insert.bind(
        randomHex(8),
        channel.name,
        channel.url,
        channel.logo,
        channel.group,
        base,
        now,
        altJson(channel.alt, channel.url),
        expires,
        days,
        channel.url,
      ),
    );
    base += 1;
  }
  let added = 0;
  for (let start = 0; start < statements.length; start += 100) {
    const results = await env.DB.batch(statements.slice(start, start + 100));
    for (const result of results) added += result.meta?.changes && result.meta.changes > 0 ? 1 : 0;
  }
  if (body.replace === true) added = Math.max(0, added - 1);
  return reply({ ok: true, added, skipped: channels.length - added, invalid });
}

async function schedule(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (!body) return fail(400, 'invalid');
  const sets: string[] = [];
  const args: (string | number)[] = [];
  const expires = expiryFrom(duration(body.durationDays));
  if (expires !== null) {
    sets.push('expires = ?');
    args.push(expires);
  }
  if (body.days !== undefined) {
    sets.push('days = ?');
    args.push(dayMask(body.days));
  }
  if (typeof body.enabled === 'boolean') {
    sets.push('enabled = ?');
    args.push(body.enabled ? 1 : 0);
  }
  if (!sets.length) return fail(400, 'invalid');
  const where: string[] = [];
  const filter: (string | number)[] = [];
  if (typeof body.group === 'string') {
    where.push('grp = ?');
    filter.push(body.group);
  }
  if (body.state === 'expired') {
    where.push('expires > 0 AND expires <= ?');
    filter.push(Math.floor(Date.now() / 1000));
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const result = await env.DB.prepare(`UPDATE channels SET ${sets.join(', ')} ${clause}`)
    .bind(...args, ...filter)
    .run();
  return reply({ ok: true, changed: result.meta?.changes || 0 });
}

const fields = (body: Record<string, unknown>) => {
  const url = text(body.url, 1000);
  return {
    name: text(body.name, 80),
    url,
    logo: text(body.logo, 500),
    grp: text(body.group, 60),
    sort: Number.isFinite(Number(body.sort)) ? Math.trunc(Number(body.sort)) : 0,
    enabled: body.enabled === false ? 0 : 1,
    alt: altJson(serversOf(body.servers), url),
    days: dayMask(body.days),
    expires: expiryFrom(duration(body.durationDays)),
  };
};

export const onRequest: PagesFunction<Env> = async ({ request, env, params }) => {
  try {
    const admin = await currentAdmin(env, request);
    if (!admin) return fail(403, 'forbidden');
    const raw = params.path;
    const segments = (Array.isArray(raw) ? raw : raw ? [raw] : []).map(String);
    if (segments[0] === 'users') return await users(request, env, segments[1]);
    if (segments[0] !== 'channels') return fail(404, 'not_found');
    const id = segments[1];
    const url = new URL(request.url);

    if (request.method === 'GET') return await listChannels(url, env);

    if (!sameOrigin(request)) return fail(403, 'origin');

    if (request.method === 'POST' && id === 'import') return await importChannels(request, env);
    if (request.method === 'POST' && id === 'schedule') return await schedule(request, env);

    if (request.method === 'DELETE' && !id) {
      if (url.searchParams.get('all') === '1') {
        const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM channels').first<{ n: number }>();
        await env.DB.prepare('DELETE FROM channels').run();
        return reply({ ok: true, removed: count?.n || 0 });
      }
      const group = url.searchParams.get('group');
      if (group !== null) {
        const result = await env.DB.prepare('DELETE FROM channels WHERE grp = ?').bind(group).run();
        return reply({ ok: true, removed: result.meta?.changes || 0 });
      }
      if (url.searchParams.get('expired') === '1') {
        const result = await env.DB.prepare('DELETE FROM channels WHERE expires > 0 AND expires <= ?')
          .bind(Math.floor(Date.now() / 1000))
          .run();
        return reply({ ok: true, removed: result.meta?.changes || 0 });
      }
      return fail(400, 'invalid');
    }

    if (request.method === 'DELETE' && id) {
      await env.DB.prepare('DELETE FROM channels WHERE id = ?').bind(id).run();
      return reply({ ok: true });
    }

    if (request.method === 'POST' || request.method === 'PUT') {
      const body = await readJson(request);
      if (!body) return fail(400, 'bad_request');
      const data = fields(body);
      if (!data.name || !webUrl(data.url)) return fail(400, 'invalid');
      if (request.method === 'POST') {
        const created = randomHex(8);
        await env.DB.prepare(
          `INSERT INTO channels (id, name, url, logo, grp, sort, enabled, created, alt, expires, days)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            created,
            data.name,
            data.url,
            data.logo,
            data.grp,
            data.sort,
            data.enabled,
            Math.floor(Date.now() / 1000),
            data.alt,
            data.expires || 0,
            data.days,
          )
          .run();
        return reply({ ok: true, id: created }, 201);
      }
      if (!id) return fail(400, 'invalid');
      const sets = ['name = ?', 'url = ?', 'logo = ?', 'grp = ?', 'sort = ?', 'enabled = ?', 'alt = ?', 'days = ?'];
      const args: (string | number)[] = [
        data.name,
        data.url,
        data.logo,
        data.grp,
        data.sort,
        data.enabled,
        data.alt,
        data.days,
      ];
      if (data.expires !== null) {
        sets.push('expires = ?');
        args.push(data.expires);
      }
      await env.DB.prepare(`UPDATE channels SET ${sets.join(', ')} WHERE id = ?`)
        .bind(...args, id)
        .run();
      return reply({ ok: true });
    }

    return fail(405, 'method');
  } catch {
    return fail(500, 'internal');
  }
};
