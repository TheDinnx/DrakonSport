import type { Env } from '../../core/env';
import { reply } from '../../core/http';
import { allow } from '../../core/security';
import { clientIp } from '../../core/http';
import { VISIBLE_SQL, visibleArgs } from '../../core/schedule';
import { currentUser } from '../../core/user-session';

interface Row {
  id: string;
  name: string;
  logo: string;
  grp: string;
  expires: number;
  alt: string;
}

const serverCount = (raw: string): number => {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length + 1 : 1;
  } catch {
    return 1;
  }
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const user = await currentUser(env, request);
    if (!user) return reply({ error: 'auth' }, 401);
    if (!(await allow(env, `ch:${clientIp(request)}`, 120, 60)))
      return reply({ error: 'too_many' }, 429);
    const { results } = await env.DB.prepare(
      `SELECT id, name, logo, grp, expires, alt FROM channels WHERE ${VISIBLE_SQL} ORDER BY sort, name`,
    )
      .bind(...visibleArgs(env))
      .all<Row>();
    const groups: string[] = [];
    const logos: string[] = [];
    const groupIndex = new Map<string, number>();
    const logoIndex = new Map<string, number>();
    const items = results.map((row) => {
      let g = groupIndex.get(row.grp);
      if (g === undefined) {
        g = groups.length;
        groups.push(row.grp);
        groupIndex.set(row.grp, g);
      }
      let l = -1;
      if (row.logo) {
        const known = logoIndex.get(row.logo);
        if (known === undefined) {
          l = logos.length;
          logos.push(row.logo);
          logoIndex.set(row.logo, l);
        } else l = known;
      }
      return [row.id, row.name, g, l, serverCount(row.alt), row.expires];
    });
    return reply({ groups, logos, items }, 200, { 'Cache-Control': 'private, max-age=30' });
  } catch {
    return reply({ error: 'internal' }, 500);
  }
};
