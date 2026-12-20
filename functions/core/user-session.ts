import type { Env } from './env';
import { digest, randomHex } from './security';

export interface User {
  id: string;
  email: string;
  name: string;
  twoFactor: boolean;
}

const COOKIE = '__Host-ds';
const MONTH = 60 * 60 * 24 * 30;

const cookieValue = (request: Request): string => {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === COOKIE) return rest.join('=');
  }
  return '';
};

const hashToken = (env: Env, token: string): Promise<string> =>
  digest(`${env.SESSION_PEPPER}:session:${token}`);

export async function openSession(env: Env, userId: string): Promise<string> {
  const token = randomHex(32);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(now).run();
  await env.DB.prepare('UPDATE users SET last_login = ? WHERE id = ?').bind(now, userId).run();
  await env.DB.prepare('INSERT INTO sessions (hash, user_id, expires) VALUES (?, ?, ?)')
    .bind(await hashToken(env, token), userId, now + MONTH)
    .run();
  return `${COOKIE}=${token}; Path=/; Max-Age=${MONTH}; HttpOnly; Secure; SameSite=Lax`;
}

export const clearCookie = (): string =>
  `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export async function closeSession(env: Env, request: Request): Promise<void> {
  const token = cookieValue(request);
  if (token) {
    await env.DB.prepare('DELETE FROM sessions WHERE hash = ?')
      .bind(await hashToken(env, token))
      .run();
  }
}

export async function currentUser(env: Env, request: Request): Promise<User | null> {
  const token = cookieValue(request);
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.totp_enabled FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.hash = ? AND s.expires > ? AND u.verified = 1`,
  )
    .bind(await hashToken(env, token), now)
    .first<{ id: string; email: string; name: string; totp_enabled: number }>();
  if (!row) return null;
  return { id: row.id, email: row.email, name: row.name, twoFactor: row.totp_enabled === 1 };
}
