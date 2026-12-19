import type { Env } from '../../../core/env';
import { clientIp, redirect } from '../../../core/http';
import { githubConfigured, stateCookie } from '../../../core/admin-session';
import { allow, randomHex } from '../../../core/security';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!githubConfigured(env)) return redirect('/#/admin/not_configured');
    if (!(await allow(env, `ip:${clientIp(request)}:github`, 20, 600))) {
      return redirect('/#/admin/too_many');
    }
    const state = randomHex(16);
    const origin = new URL(request.url).origin;
    const query = new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID as string,
      redirect_uri: `${origin}/api/auth/github/callback`,
      scope: 'read:user user:email',
      state,
      allow_signup: 'false',
    });
    return redirect(`https://github.com/login/oauth/authorize?${query.toString()}`, [
      stateCookie(state),
    ]);
  } catch {
    return redirect('/#/admin/failed');
  }
};
