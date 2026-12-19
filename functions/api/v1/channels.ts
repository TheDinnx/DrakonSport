import type { Env } from '../../core/env';
import { reply } from '../../core/http';
import { allow } from '../../core/security';
import { clientIp } from '../../core/http';
import { currentUser } from '../../core/user-session';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await currentUser(env, request);
    if (!user) return reply({ error: 'auth' }, 401);
    if (!(await allow(env, `ch:${clientIp(request)}`, 120, 60)))
      return reply({ error: 'too_many' }, 429);
    const { results } = await env.DB.prepare(
      'SELECT id, name, logo, grp FROM channels WHERE enabled = 1 ORDER BY sort, name',
    ).all<{ id: string; name: string; logo: string; grp: string }>();
    return reply(results.map((r) => ({ id: r.id, name: r.name, logo: r.logo, group: r.grp })));
  } catch {
    return reply({ error: 'internal' }, 500);
  }
};
