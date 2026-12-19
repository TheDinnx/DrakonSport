import type { Env } from '../../core/env';
import { readJson, reply, sameOrigin, text } from '../../core/http';
import { randomHex } from '../../core/security';
import { currentAdmin } from '../../core/admin-session';
import { MAX_PLAYLIST_CHARS, parsePlaylist } from '../../core/playlist';

interface ChannelRow {
  id: string;
  name: string;
  url: string;
  logo: string;
  grp: string;
  sort: number;
  enabled: number;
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

const streamUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

const fields = (body: Record<string, unknown>) => ({
  name: text(body.name, 80),
  url: text(body.url, 1000),
  logo: text(body.logo, 500),
  grp: text(body.group, 60),
  sort: Number.isFinite(Number(body.sort)) ? Math.trunc(Number(body.sort)) : 0,
  enabled: body.enabled === false ? 0 : 1,
});

export const onRequest: PagesFunction<Env> = async ({ request, env, params }) => {
  try {
    const admin = await currentAdmin(env, request);
    if (!admin) return fail(403, 'forbidden');
    const raw = params.path;
    const segments = (Array.isArray(raw) ? raw : raw ? [raw] : []).map(String);
    if (segments[0] === 'users') return await users(request, env, segments[1]);
    if (segments[0] !== 'channels') return fail(404, 'not_found');
    const id = segments[1];

    if (request.method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT id, name, url, logo, grp, sort, enabled FROM channels ORDER BY sort, name',
      ).all<ChannelRow>();
      return reply({
        channels: results.map((r) => ({
          id: r.id,
          name: r.name,
          url: r.url,
          logo: r.logo,
          group: r.grp,
          sort: r.sort,
          enabled: r.enabled === 1,
        })),
      });
    }

    if (!sameOrigin(request)) return fail(403, 'origin');

    if (request.method === 'POST' && id === 'import') {
      const body = await readJson(request);
      const playlist = body && typeof body.playlist === 'string' ? body.playlist : '';
      if (!playlist || playlist.length > MAX_PLAYLIST_CHARS) return fail(400, 'invalid');
      const { channels, invalid } = parsePlaylist(playlist);
      if (!channels.length) return fail(400, 'empty_playlist');

      const replace = body?.replace === true;
      const known = new Set<string>();
      let base = 0;
      if (!replace) {
        const { results } = await env.DB.prepare('SELECT url, sort FROM channels').all<{
          url: string;
          sort: number;
        }>();
        for (const row of results) {
          known.add(row.url);
          if (row.sort >= base) base = row.sort + 1;
        }
      }

      const fresh = channels.filter((channel) => {
        if (known.has(channel.url)) return false;
        known.add(channel.url);
        return true;
      });
      const now = Math.floor(Date.now() / 1000);
      const insert = env.DB.prepare(
        `INSERT INTO channels (id, name, url, logo, grp, sort, enabled, created)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
      );
      const statements: D1PreparedStatement[] = [];
      if (replace) statements.push(env.DB.prepare('DELETE FROM channels'));
      fresh.forEach((channel, index) => {
        statements.push(
          insert.bind(
            randomHex(8),
            channel.name,
            channel.url,
            channel.logo,
            channel.group,
            base + index,
            now,
          ),
        );
      });
      for (let start = 0; start < statements.length; start += 50) {
        await env.DB.batch(statements.slice(start, start + 50));
      }
      return reply({
        ok: true,
        added: fresh.length,
        skipped: channels.length - fresh.length,
        invalid,
      });
    }

    if (request.method === 'DELETE' && id) {
      await env.DB.prepare('DELETE FROM channels WHERE id = ?').bind(id).run();
      return reply({ ok: true });
    }

    if (request.method === 'POST' || request.method === 'PUT') {
      const body = await readJson(request);
      if (!body) return fail(400, 'bad_request');
      const data = fields(body);
      if (!data.name || !streamUrl(data.url)) return fail(400, 'invalid');
      if (request.method === 'POST') {
        const created = randomHex(8);
        await env.DB.prepare(
          `INSERT INTO channels (id, name, url, logo, grp, sort, enabled, created)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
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
          )
          .run();
        return reply({ ok: true, id: created }, 201);
      }
      if (!id) return fail(400, 'invalid');
      await env.DB.prepare(
        `UPDATE channels SET name = ?, url = ?, logo = ?, grp = ?, sort = ?, enabled = ? WHERE id = ?`,
      )
        .bind(data.name, data.url, data.logo, data.grp, data.sort, data.enabled, id)
        .run();
      return reply({ ok: true });
    }

    return fail(405, 'method');
  } catch {
    return fail(500, 'internal');
  }
};
