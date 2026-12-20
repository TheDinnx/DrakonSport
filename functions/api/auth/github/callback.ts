import type { Env } from '../../../core/env';
import { clientIp, redirect } from '../../../core/http';
import {
  clearStateCookie,
  githubConfigured,
  matchesAdmin,
  openAdminSession,
  stateMatches,
} from '../../../core/admin-session';
import { clearModeCookie, readMode, userForEmail } from '../../../core/oauth';
import { allow } from '../../../core/security';
import { githubProfile, saveProfile } from '../../../core/profile';
import { enter } from '../../../core/twofactor';

const AGENT = 'DrakonSport-Admin';

interface GithubEmail {
  email: string;
  verified: boolean;
  primary?: boolean;
}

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
  const mode = readMode(request);
  const done = (target: string, cookies: string[] = []) =>
    redirect(target, [clearStateCookie(), clearModeCookie(), ...cookies]);
  const fail = (code: string) => done(mode === 'user' ? `/#/account/${code}` : `/#/admin/${code}`);
  try {
    if (!githubConfigured(env)) {
      return fail(mode === 'user' ? 'github_not_configured' : 'not_configured');
    }
    if (!(await allow(env, `ip:${clientIp(request)}:github-callback`, 20, 600))) {
      return fail('too_many');
    }
    const url = new URL(request.url);
    const code = url.searchParams.get('code') || '';
    const state = url.searchParams.get('state') || '';
    if (!code || !stateMatches(request, state)) return fail('failed');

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
    if (!token) return fail('failed');

    const profile = await getJson<any>(
      'https://api.github.com/user',
      token,
    );
    const emails = await getJson<GithubEmail[]>('https://api.github.com/user/emails', token);
    if (!profile?.login || !emails) return fail('failed');

    if (mode === 'user') {
      const verified = emails.filter((item) => item.verified);
      const chosen = verified.find((item) => item.primary) || verified[0];
      if (!chosen) return fail('no_email');
      const id = await userForEmail(
        env,
        chosen.email.toLowerCase(),
        profile.name || profile.login,
        'github',
      );
      const [repos, orgs, socials] = await Promise.all([
        getJson<any[]>(
          `https://api.github.com/users/${encodeURIComponent(profile.login)}/repos?sort=updated&per_page=8&type=owner`,
          token,
        ),
        getJson<any[]>(`https://api.github.com/users/${encodeURIComponent(profile.login)}/orgs`, token),
        getJson<any[]>('https://api.github.com/user/social_accounts', token),
      ]);
      await saveProfile(
        env,
        id,
        'github',
        githubProfile(profile, {
          repos: repos || [],
          orgs: orgs || [],
          socials: socials || [],
          emails,
        }),
      );
      const entry = await enter(env, id);
      return entry.kind === 'challenge'
        ? done('/#/account/2fa', [entry.cookie])
        : done('/#/scores', [entry.cookie]);
    }

    const email = matchesAdmin(env, { login: profile.login, emails });
    if (!email) return fail('denied');
    const cookie = await openAdminSession(env, { login: profile.login, email });
    return done('/#/admin', [cookie]);
  } catch {
    return fail('failed');
  }
};
