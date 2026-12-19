import type { Env } from '../../../core/env';
import { clientIp, redirect } from '../../../core/http';
import {
  clearStateCookie,
  githubConfigured,
  matchesAdmin,
  openAdminSession,
  stateMatches,
} from '../../../core/admin-session';
import { allow } from '../../../core/security';

const AGENT = 'DrakonSport-Admin';

const getJson = async <T>(url: string, token: string): Promise<T | null> => {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': AGENT,
      'X-GitHub-Api-Version': '2022-11-28',
    },
    signal: AbortSignal.timeout(10000),
  });
  return response.ok ? ((await response.json()) as T) : null;
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const done = (target: string, cookies: string[] = []) =>
    redirect(target, [clearStateCookie(), ...cookies]);
  try {
    if (!githubConfigured(env)) return done('/#/admin/not_configured');
    if (!(await allow(env, `ip:${clientIp(request)}:github-callback`, 20, 600))) {
      return done('/#/admin/too_many');
    }
    const url = new URL(request.url);
    const code = url.searchParams.get('code') || '';
    const state = url.searchParams.get('state') || '';
    if (!code || !stateMatches(request, state)) return done('/#/admin/failed');

    const exchange = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': AGENT,
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: `${url.origin}/api/auth/github/callback`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const granted = (await exchange.json().catch(() => ({}))) as { access_token?: string };
    const token = granted.access_token || '';
    if (!token) return done('/#/admin/failed');

    const profile = await getJson<{ login?: string }>('https://api.github.com/user', token);
    const emails = await getJson<{ email: string; verified: boolean }[]>(
      'https://api.github.com/user/emails',
      token,
    );
    if (!profile?.login || !emails) return done('/#/admin/failed');

    const email = matchesAdmin(env, { login: profile.login, emails });
    if (!email) return done('/#/admin/denied');

    const cookie = await openAdminSession(env, { login: profile.login, email });
    return done('/#/admin', [cookie]);
  } catch {
    return done('/#/admin/failed');
  }
};
