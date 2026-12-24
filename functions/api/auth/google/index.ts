import type { Env } from '../../../core/env';
import { clientIp, redirect } from '../../../core/http';
import { googleConfigured, googleStateCookie } from '../../../core/oauth';
import { allow, randomHex } from '../../../core/security';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    if (!googleConfigured(env)) return redirect('/#/account/google_not_configured');
    if (!(await allow(env, `ip:${clientIp(request)}:google`, 20, 600))) {
      return redirect('/#/account/too_many');
    }
    const state = randomHex(16);
    const query = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID as string,
      redirect_uri: `${new URL(request.url).origin}/api/auth/google/callback`,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      access_type: 'offline',
      prompt: 'select_account consent',
    });
    return redirect(`https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`, [
      googleStateCookie(state),
    ]);
  } catch {
    return redirect('/#/account/failed');
  }
};
