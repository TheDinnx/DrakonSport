import type { Env } from '../../../core/env';
import { clientIp, redirect } from '../../../core/http';
import {
  clearGoogleStateCookie,
  googleConfigured,
  googleStateMatches,
  userForEmail,
} from '../../../core/oauth';
import { allow } from '../../../core/security';
import { saveGoogleLogin } from '../../../core/profile';
import { enter } from '../../../core/twofactor';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const done = (target: string, cookies: string[] = []) =>
    redirect(target, [clearGoogleStateCookie(), ...cookies]);
  const fail = (code: string) => done(`/#/account/${code}`);
  try {
    if (!googleConfigured(env)) return fail('google_not_configured');
    if (!(await allow(env, `ip:${clientIp(request)}:google-callback`, 20, 600))) {
      return fail('too_many');
    }
    const url = new URL(request.url);
    const code = url.searchParams.get('code') || '';
    const state = url.searchParams.get('state') || '';
    if (!code || !googleStateMatches(request, state)) return fail('failed');

    const exchange = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID as string,
        client_secret: env.GOOGLE_CLIENT_SECRET as string,
        redirect_uri: `${url.origin}/api/auth/google/callback`,
        grant_type: 'authorization_code',
      }).toString(),
      signal: AbortSignal.timeout(10000),
    });
    const granted = (await exchange.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string };
    if (!granted.access_token) return fail('failed');

    const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${granted.access_token}` },
      signal: AbortSignal.timeout(10000),
    });
    const profile = (await response.json().catch(() => ({}))) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
    };
    const full = profile as Record<string, unknown>;
    if (!profile.email || profile.email_verified !== true) return fail('no_email');

    const id = await userForEmail(env, profile.email.toLowerCase(), profile.name || '', 'google');
    await saveGoogleLogin(env, id, full, granted.refresh_token);
    const entry = await enter(env, id);
    return entry.kind === 'challenge'
      ? done('/#/account/2fa', [entry.cookie])
      : done('/#/scores', [entry.cookie]);
  } catch {
    return fail('failed');
  }
};
