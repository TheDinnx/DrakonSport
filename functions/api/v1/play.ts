import type { Env } from '../../core/env';
import { clientIp, reply } from '../../core/http';
import { allow } from '../../core/security';
import { currentUser } from '../../core/user-session';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await currentUser(env, request);
    if (!user) return reply({ error: 'auth' }, 401);
    const id = new URL(request.url).searchParams.get('id') || '';
    if (!/^[0-9a-f]{16}$/.test(id)) return reply({ error: 'bad_id' }, 400);
    if (!(await allow(env, `play:${user.id}:${clientIp(request)}`, 60, 60))) {
      return reply({ error: 'too_many' }, 429);
    }
    const row = await env.DB.prepare('SELECT url FROM channels WHERE id = ? AND enabled = 1')
      .bind(id)
      .first<{ url: string }>();
    if (!row) return reply({ error: 'missing' }, 404);
    return reply({ url: row.url });
  } catch {
    return reply({ error: 'internal' }, 500);
  }
};
