import type { Env } from '../../core/env';
import { clientIp, reply } from '../../core/http';
import { VISIBLE_SQL, visibleArgs } from '../../core/schedule';
import { allow } from '../../core/security';
import { ANY_TYPE, publicTarget, serverUrl } from '../../core/streams';
import { currentUser } from '../../core/user-session';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await currentUser(env, request);
    if (!user) return reply({ error: 'auth' }, 401);
    const params = new URL(request.url).searchParams;
    const id = params.get('id') || '';
    const s = params.get('s') || '0';
    if (!/^[0-9a-f]{16}$/.test(id) || !/^\d$/.test(s)) return reply({ error: 'bad_id' }, 400);
    if (!(await allow(env, `ping:${user.id}:${clientIp(request)}`, 240, 60))) {
      return reply({ error: 'too_many' }, 429);
    }
    const row = await env.DB.prepare(
      `SELECT url, alt FROM channels WHERE id = ? AND ${VISIBLE_SQL}`,
    )
      .bind(id, ...visibleArgs(env))
      .first<{ url: string; alt: string }>();
    if (!row) return reply({ error: 'missing' }, 404);
    const target = publicTarget(serverUrl(row, Number(s)));
    if (!target) return reply({ ok: false, ms: null, status: 0 });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const started = Date.now();
    try {
      const response = await fetch(target.href, {
        headers: { 'User-Agent': 'VLC/3.0.20 LibVLC/3.0.20', Range: 'bytes=0-2047', Accept: ANY_TYPE },
        redirect: 'follow',
        signal: controller.signal,
      });
      const ms = Date.now() - started;
      let ok = response.status === 200 || response.status === 206;
      if (ok && response.body) {
        const reader = response.body.getReader();
        const chunk = await reader.read();
        await reader.cancel().catch(() => undefined);
        const bytes = chunk.value;
        const path = target.pathname.toLowerCase();
        if (!bytes || bytes.length === 0) ok = false;
        else if (/\.m3u8?$/.test(path)) {
          ok = new TextDecoder().decode(bytes).includes('#EXTM3U');
        }
      } else if (ok) {
        ok = false;
      }
      return reply({ ok, ms, status: response.status });
    } catch {
      return reply({ ok: false, ms: null, status: 0 });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return reply({ error: 'internal' }, 500);
  }
};
