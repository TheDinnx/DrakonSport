import type { Env } from './env';
import { hashPassword, randomHex, same } from './security';

export type Provider = 'email' | 'github' | 'google';
export type Mode = 'user' | 'admin';

const MODE = '__Host-dsm';
const GOOGLE_STATE = '__Host-dsg';
const TTL = 600;

export const cookieOf = (request: Request, name: string): string => {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return '';
};

const set = (name: string, value: string): string =>
  `${name}=${value}; Path=/; Max-Age=${TTL}; HttpOnly; Secure; SameSite=Lax`;

const clear = (name: string): string => `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export const modeCookie = (mode: Mode): string => set(MODE, mode);
export const clearModeCookie = (): string => clear(MODE);
export const readMode = (request: Request): Mode =>
  cookieOf(request, MODE) === 'user' ? 'user' : 'admin';

export const googleConfigured = (env: Env): boolean =>
  Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

export const googleStateCookie = (value: string): string => set(GOOGLE_STATE, value);
export const clearGoogleStateCookie = (): string => clear(GOOGLE_STATE);
export const googleStateMatches = (request: Request, given: string): boolean => {
  const stored = cookieOf(request, GOOGLE_STATE);
  return /^[0-9a-f]{32}$/.test(stored) && same(stored, given);
};

export async function userForEmail(
  env: Env,
  email: string,
  name: string,
  provider: Provider,
): Promise<string> {
  const found = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string }>();
  if (found) {
    await env.DB.prepare('UPDATE users SET verified = 1 WHERE id = ?').bind(found.id).run();
    return found.id;
  }
  const id = randomHex(12);
  const display = (name || email.split('@')[0]).slice(0, 60);
  await env.DB.prepare(
    'INSERT OR IGNORE INTO users (id, email, name, pass, verified, created, provider) VALUES (?, ?, ?, ?, 1, ?, ?)',
  )
    .bind(
      id,
      email,
      display,
      await hashPassword(randomHex(24)),
      Math.floor(Date.now() / 1000),
      provider,
    )
    .run();
  const saved = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string }>();
  return saved?.id || id;
}
