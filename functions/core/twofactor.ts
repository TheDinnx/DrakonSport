import type { Env } from './env';
import { allow, digest, randomHex, same } from './security';
import { checkTotp, newRecoveryCodes, newSecret, openSecret, otpauthUri, sealSecret } from './totp';
import { openSession } from './user-session';

const CHALLENGE_COOKIE = '__Host-dsc';
const CHALLENGE_TTL = 300;
const ISSUER = 'DrakonSport';

interface Row {
  email: string;
  totp_secret: string;
  totp_enabled: number;
  totp_last: number;
}

const row = (env: Env, userId: string): Promise<Row | null> =>
  env.DB.prepare('SELECT email, totp_secret, totp_enabled, totp_last FROM users WHERE id = ?')
    .bind(userId)
    .first<Row>();

const recoveryHash = (env: Env, userId: string, code: string): Promise<string> =>
  digest(`${env.SESSION_PEPPER}:recovery:${userId}:${code.toLowerCase()}`);

export async function twoFactorState(env: Env, userId: string) {
  const user = await row(env, userId);
  const left = await env.DB.prepare(
    'SELECT COUNT(*) AS total FROM recovery_codes WHERE user_id = ? AND used = 0',
  )
    .bind(userId)
    .first<{ total: number }>();
  return { enabled: Boolean(user?.totp_enabled), recoveryLeft: left?.total || 0 };
}

export async function beginSetup(env: Env, userId: string) {
  const user = await row(env, userId);
  if (!user) return null;
  if (user.totp_enabled) return 'enabled' as const;
  const secret = newSecret();
  await env.DB.prepare('UPDATE users SET totp_secret = ?, totp_last = 0 WHERE id = ?')
    .bind(await sealSecret(env, secret), userId)
    .run();
  return { secret, uri: otpauthUri(secret, user.email, ISSUER) };
}

async function storeCodes(env: Env, userId: string): Promise<string[]> {
  const codes = newRecoveryCodes();
  await env.DB.prepare('DELETE FROM recovery_codes WHERE user_id = ?').bind(userId).run();
  const hashes = await Promise.all(codes.map((code) => recoveryHash(env, userId, code)));
  await env.DB.batch(
    hashes.map((hash) =>
      env.DB.prepare('INSERT INTO recovery_codes (user_id, hash, used) VALUES (?, ?, 0)').bind(
        userId,
        hash,
      ),
    ),
  );
  return codes;
}

export async function confirmSetup(env: Env, userId: string, code: string) {
  if (!(await allow(env, `totp:${userId}`, 8, 900))) return 'throttled' as const;
  const user = await row(env, userId);
  if (!user || user.totp_enabled || !user.totp_secret) return null;
  const secret = await openSecret(env, user.totp_secret);
  if (!secret) return null;
  const step = await checkTotp(secret, code, 0);
  if (step === null) return null;
  await env.DB.prepare('UPDATE users SET totp_enabled = 1, totp_last = ? WHERE id = ?')
    .bind(step, userId)
    .run();
  return storeCodes(env, userId);
}

export async function verifySecondFactor(env: Env, userId: string, input: string) {
  if (!(await allow(env, `totp:${userId}`, 8, 900))) return 'throttled' as const;
  const user = await row(env, userId);
  if (!user || !user.totp_enabled) return false;
  const code = input.trim();
  if (/^\d{6}$/.test(code)) {
    const secret = await openSecret(env, user.totp_secret);
    if (!secret) return false;
    const step = await checkTotp(secret, code, user.totp_last);
    if (step === null) return false;
    await env.DB.prepare('UPDATE users SET totp_last = ? WHERE id = ?').bind(step, userId).run();
    return true;
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{8}$/i.test(code)) return false;
  const hash = await recoveryHash(env, userId, code);
  const found = await env.DB.prepare(
    'SELECT hash FROM recovery_codes WHERE user_id = ? AND hash = ? AND used = 0',
  )
    .bind(userId, hash)
    .first<{ hash: string }>();
  if (!found || !same(found.hash, hash)) return false;
  await env.DB.prepare('UPDATE recovery_codes SET used = 1 WHERE user_id = ? AND hash = ?')
    .bind(userId, hash)
    .run();
  return true;
}

export async function regenerateCodes(env: Env, userId: string): Promise<string[]> {
  return storeCodes(env, userId);
}

export async function disableTwoFactor(env: Env, userId: string): Promise<void> {
  await env.DB.prepare(
    "UPDATE users SET totp_enabled = 0, totp_secret = '', totp_last = 0 WHERE id = ?",
  )
    .bind(userId)
    .run();
  await env.DB.prepare('DELETE FROM recovery_codes WHERE user_id = ?').bind(userId).run();
}

const challengeHash = (env: Env, token: string): Promise<string> =>
  digest(`${env.SESSION_PEPPER}:challenge:${token}`);

export const challengeCookie = (token: string): string =>
  `${CHALLENGE_COOKIE}=${token}; Path=/; Max-Age=${CHALLENGE_TTL}; HttpOnly; Secure; SameSite=Lax`;

export const clearChallengeCookie = (): string =>
  `${CHALLENGE_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export const challengeFrom = (request: Request, given: string): string => {
  if (/^[0-9a-f]{64}$/.test(given)) return given;
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === CHALLENGE_COOKIE) return rest.join('=');
  }
  return '';
};

async function openChallenge(env: Env, userId: string): Promise<string> {
  const token = randomHex(32);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare('DELETE FROM challenges WHERE expires < ?').bind(now).run();
  await env.DB.prepare('INSERT INTO challenges (hash, user_id, expires, tries) VALUES (?, ?, ?, 0)')
    .bind(await challengeHash(env, token), userId, now + CHALLENGE_TTL)
    .run();
  return token;
}

export async function takeChallenge(env: Env, token: string): Promise<string | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const now = Math.floor(Date.now() / 1000);
  const hash = await challengeHash(env, token);
  const found = await env.DB.prepare(
    'SELECT user_id, expires, tries FROM challenges WHERE hash = ?',
  )
    .bind(hash)
    .first<{ user_id: string; expires: number; tries: number }>();
  if (!found || found.expires < now || found.tries >= 5) return null;
  await env.DB.prepare('UPDATE challenges SET tries = tries + 1 WHERE hash = ?').bind(hash).run();
  return found.user_id;
}

export async function closeChallenge(env: Env, token: string): Promise<void> {
  await env.DB.prepare('DELETE FROM challenges WHERE hash = ?')
    .bind(await challengeHash(env, token))
    .run();
}

export type Entry =
  | { kind: 'session'; cookie: string }
  | { kind: 'challenge'; token: string; cookie: string };

export async function enter(env: Env, userId: string): Promise<Entry> {
  const user = await row(env, userId);
  if (user?.totp_enabled) {
    const token = await openChallenge(env, userId);
    return { kind: 'challenge', token, cookie: challengeCookie(token) };
  }
  return { kind: 'session', cookie: await openSession(env, userId) };
}
