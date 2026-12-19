import type { Env } from '../../../core/env';
import { clientIp, redirect } from '../../../core/http';
import { githubConfigured, stateCookie } from '../../../core/admin-session';
import { modeCookie, type Mode } from '../../../core/oauth';
import { allow, randomHex } from '../../../core/security';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const mode: Mode = url.searchParams.get('mode') === 'user' ? 'user' : 'admin';
  const back = (code: string) =>
    redirect(mode === 'user' ? `/#/account/${code}` : `/#/admin/${code}`);
  try {
    if (!githubConfigured(env)) return back(mode === 'user' ? 'github_not_configured' : 'not_configured');
    if (!(await allow(env, `ip:${clientIp(request)}:github`, 20, 600))) return back('too_many');
    const state = randomHex(16);
    const query = new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID as string,
      redirect_uri: `${url.origin}/api/auth/github/callback`,
      scope: 'read:user user:email',
      state,
      allow_signup: mode === 'user' ? 'true' : 'false',
    });
    return redirect(`https://github.com/login/oauth/authorize?${query.toString()}`, [
      stateCookie(state),
      modeCookie(mode),
    ]);
  } catch {
    return back('failed');
  }
};
