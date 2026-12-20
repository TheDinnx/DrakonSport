import type { Env } from '../../core/env';
import { parseLang } from '../../core/env';
import { clientIp, EMAIL, readJson, reply, sameOrigin, text } from '../../core/http';
import { mailReady, sendCode, type Purpose } from '../../core/mail';
import {
  allow,
  checkPassword,
  codeHash,
  hashPassword,
  makeCode,
  randomHex,
  same,
} from '../../core/security';
import { clearAdminCookie, closeAdminSession, currentAdmin } from '../../core/admin-session';
import { clearCookie, closeSession, currentUser, openSession } from '../../core/user-session';
import {
  beginSetup,
  challengeFrom,
  clearChallengeCookie,
  closeChallenge,
  confirmSetup,
  disableTwoFactor,
  enter,
  regenerateCodes,
  takeChallenge,
  twoFactorState,
  verifySecondFactor,
  type Entry,
} from '../../core/twofactor';
import { loadProfiles } from '../../core/profile';

const CODE_TTL = 600;
const MAX_TRIES = 5;

const fail = (status: number, code: string): Response => reply({ error: code }, status);

async function issueCode(
  env: Env,
  email: string,
  purpose: Purpose,
  lang: 'en' | 'ar',
  site: string,
) {
  if (!(await allow(env, `code:${email}`, 5, 3600))) return 'throttled' as const;
  const code = makeCode();
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    `INSERT OR REPLACE INTO codes (email, purpose, hash, expires, tries) VALUES (?, ?, ?, ?, 0)`,
  )
    .bind(email, purpose, await codeHash(env, email, purpose, code), now + CODE_TTL)
    .run();
  return (await sendCode(env, email, code, purpose, lang, site)) ? ('sent' as const) : ('mail' as const);
}

async function consumeCode(env: Env, email: string, purpose: Purpose, code: string) {
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    'SELECT hash, expires, tries FROM codes WHERE email = ? AND purpose = ?',
  )
    .bind(email, purpose)
    .first<{ hash: string; expires: number; tries: number }>();
  if (!row || row.expires < now || row.tries >= MAX_TRIES) return false;
  const ok = same(row.hash, await codeHash(env, email, purpose, code));
  if (!ok) {
    await env.DB.prepare('UPDATE codes SET tries = tries + 1 WHERE email = ? AND purpose = ?')
      .bind(email, purpose)
      .run();
    return false;
  }
  await env.DB.prepare('DELETE FROM codes WHERE email = ? AND purpose = ?')
    .bind(email, purpose)
    .run();
  return true;
}

const userId = async (env: Env, email: string): Promise<string> =>
  (
    await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: string }>()
  )?.id || '';

const approve = async (env: Env, id: string): Promise<Response> => {
  await env.DB.prepare('UPDATE users SET verified = 1 WHERE id = ?').bind(id).run();
  return reply({ ok: true, verified: true }, 200, { 'Set-Cookie': await openSession(env, id) });
};

const through = (entry: Entry): Response =>
  entry.kind === 'challenge'
    ? reply({ needs2fa: true, challenge: entry.token }, 200, { 'Set-Cookie': entry.cookie })
    : reply({ ok: true }, 200, { 'Set-Cookie': entry.cookie });

const validPassword = (value: string): boolean => value.length >= 8 && value.length <= 128;

const outcome = (state: 'sent' | 'mail' | 'throttled'): Response =>
  state === 'sent'
    ? reply({ ok: true })
    : state === 'throttled'
      ? fail(429, 'too_many')
      : fail(502, 'mail_failed');

async function handle(request: Request, env: Env, action: string): Promise<Response> {
  if (action === 'me' && request.method === 'GET') {
    const [user, admin] = await Promise.all([
      currentUser(env, request),
      currentAdmin(env, request),
    ]);
    return reply({ user, admin });
  }
  if (action === 'profile' && request.method === 'GET') {
    const user = await currentUser(env, request);
    if (!user) return fail(401, 'signed_out');
    const meta = await env.DB.prepare('SELECT created, last_login, provider FROM users WHERE id = ?')
      .bind(user.id)
      .first<{ created: number; last_login: number; provider: string }>();
    return reply({
      user: { ...user, created: meta?.created || 0, lastLogin: meta?.last_login || 0, provider: meta?.provider || 'email' },
      twoFactor: await twoFactorState(env, user.id),
      profiles: await loadProfiles(env, user.id),
    });
  }
  if (request.method !== 'POST') return fail(405, 'method');
  if (!sameOrigin(request)) return fail(403, 'origin');
  const body = await readJson(request);
  if (!body) return fail(400, 'bad_request');

  const ip = clientIp(request);
  if (!(await allow(env, `ip:${ip}:auth`, 40, 600))) return fail(429, 'too_many');

  const email = text(body.email, 254).toLowerCase();
  const lang = parseLang(text(body.lang, 4));

  if (action === 'logout') {
    await closeSession(env, request);
    await closeAdminSession(env, request);
    return reply({ ok: true }, 200, { 'Set-Cookie': [clearCookie(), clearAdminCookie()] });
  }

  if (action.startsWith('2fa/')) {
    const code = text(body.code, 20);
    if (action === '2fa/login') {
      const token = challengeFrom(request, text(body.challenge, 64));
      const id = await takeChallenge(env, token);
      if (!id) return fail(401, 'challenge');
      const ok = await verifySecondFactor(env, id, code);
      if (ok === 'throttled') return fail(429, 'too_many');
      if (!ok) return fail(401, 'bad_2fa');
      await closeChallenge(env, token);
      return reply({ ok: true }, 200, {
        'Set-Cookie': [await openSession(env, id), clearChallengeCookie()],
      });
    }
    const user = await currentUser(env, request);
    if (!user) return fail(401, 'signed_out');
    if (action === '2fa/setup') {
      const started = await beginSetup(env, user.id);
      if (started === 'enabled') return fail(409, 'already');
      return started ? reply(started) : fail(400, 'bad_request');
    }
    if (action === '2fa/enable') {
      const codes = await confirmSetup(env, user.id, code);
      if (codes === 'throttled') return fail(429, 'too_many');
      return codes ? reply({ ok: true, codes }) : fail(400, 'bad_2fa');
    }
    if (action === '2fa/disable' || action === '2fa/recovery') {
      const ok = await verifySecondFactor(env, user.id, code);
      if (ok === 'throttled') return fail(429, 'too_many');
      if (!ok) return fail(400, 'bad_2fa');
      if (action === '2fa/disable') {
        await disableTwoFactor(env, user.id);
        return reply({ ok: true });
      }
      return reply({ ok: true, codes: await regenerateCodes(env, user.id) });
    }
    return fail(404, 'not_found');
  }

  if (!EMAIL.test(email)) return fail(400, 'bad_email');

  if (action === 'signup') {
    const name = text(body.name, 60);
    const password = text(body.password, 200);
    if (!name) return fail(400, 'bad_name');
    if (!validPassword(password)) return fail(400, 'weak_password');
    const existing = await env.DB.prepare('SELECT id, verified FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string; verified: number }>();
    if (existing?.verified) return fail(409, 'exists');
    const hash = await hashPassword(password);
    if (existing) {
      await env.DB.prepare('UPDATE users SET name = ?, pass = ? WHERE id = ?')
        .bind(name, hash, existing.id)
        .run();
    } else {
      await env.DB.prepare(
        'INSERT INTO users (id, email, name, pass, verified, created) VALUES (?, ?, ?, ?, 0, ?)',
      )
        .bind(randomHex(12), email, name, hash, Math.floor(Date.now() / 1000))
        .run();
    }
    const id = existing?.id || (await userId(env, email));
    if (!mailReady(env)) return approve(env, id);
    const state = await issueCode(env, email, 'verify', lang, new URL(request.url).origin);
    return state === 'mail' ? approve(env, id) : outcome(state);
  }

  if (action === 'resend') {
    const row = await env.DB.prepare('SELECT verified FROM users WHERE email = ?')
      .bind(email)
      .first<{ verified: number }>();
    if (!row || row.verified) return reply({ ok: true });
    return outcome(await issueCode(env, email, 'verify', lang, new URL(request.url).origin));
  }

  if (action === 'verify') {
    const code = text(body.code, 6);
    if (!/^\d{6}$/.test(code)) return fail(400, 'bad_code');
    if (!(await consumeCode(env, email, 'verify', code))) return fail(400, 'wrong_code');
    const user = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string }>();
    if (!user) return fail(400, 'wrong_code');
    await env.DB.prepare('UPDATE users SET verified = 1 WHERE id = ?').bind(user.id).run();
    return reply({ ok: true }, 200, { 'Set-Cookie': await openSession(env, user.id) });
  }

  if (action === 'login') {
    const password = text(body.password, 200);
    if (!(await allow(env, `login:${email}`, 8, 900))) return fail(429, 'too_many');
    const row = await env.DB.prepare('SELECT id, pass, verified FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string; pass: string; verified: number }>();
    const valid = row ? await checkPassword(password, row.pass) : false;
    if (!row || !valid) return fail(401, 'invalid');
    if (!row.verified) {
      if (!mailReady(env)) return approve(env, row.id);
      const state = await issueCode(env, email, 'verify', lang, new URL(request.url).origin);
      if (state === 'mail') return approve(env, row.id);
      return state === 'sent' ? reply({ needsVerify: true }) : outcome(state);
    }
    return through(await enter(env, row.id));
  }

  if (action === 'forgot') {
    const row = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string }>();
    if (!mailReady(env)) return fail(503, 'mail_unavailable');
    if (!row) return reply({ ok: true });
    return outcome(await issueCode(env, email, 'reset', lang, new URL(request.url).origin));
  }

  if (action === 'reset') {
    const code = text(body.code, 6);
    const password = text(body.password, 200);
    if (!/^\d{6}$/.test(code)) return fail(400, 'bad_code');
    if (!validPassword(password)) return fail(400, 'weak_password');
    if (!(await consumeCode(env, email, 'reset', code))) return fail(400, 'wrong_code');
    const row = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string }>();
    if (!row) return fail(400, 'wrong_code');
    await env.DB.prepare('UPDATE users SET pass = ?, verified = 1 WHERE id = ?')
      .bind(await hashPassword(password), row.id)
      .run();
    await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.id).run();
    return through(await enter(env, row.id));
  }

  return fail(404, 'not_found');
}

export const onRequest: PagesFunction<Env> = async ({ request, env, params }) => {
  const raw = params.path;
  const action = (Array.isArray(raw) ? raw : [String(raw || '')]).join('/');
  try {
    return await handle(request, env, action);
  } catch {
    return fail(500, 'internal');
  }
};
