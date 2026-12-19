import type { Env } from './env';
import { digest, randomHex, same } from './security';

export interface Admin {
  login: string;
  email: string;
}

export interface GithubProfile {
  login: string;
  emails: { email: string; verified: boolean }[];
}

const SESSION = '__Host-dsa';
const STATE = '__Host-dso';
const SESSION_TTL = 60 * 60 * 12;
const STATE_TTL = 600;

const readCookie = (request: Request, name: string): string => {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return '';
};

const hashToken = (env: Env, token: string): Promise<string> =>
  digest(`${env.SESSION_PEPPER}:admin:${token}`);

export const allowedLogin = (env: Env): string =>
  (env.ADMIN_GITHUB_LOGIN || 'TheDinnx').trim().toLowerCase();

export const allowedEmail = (env: Env): string =>
  (env.ADMIN_GITHUB_EMAIL || 'ssdcv101@gmail.com').trim().toLowerCase();

export const githubConfigured = (env: Env): boolean =>
  Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);

export const matchesAdmin = (env: Env, profile: GithubProfile): string | null => {
  if (profile.login.toLowerCase() !== allowedLogin(env)) return null;
  const wanted = allowedEmail(env);
  const hit = profile.emails.find((item) => item.verified && item.email.toLowerCase() === wanted);
  return hit ? wanted : null;
};

export async function openAdminSession(env: Env, admin: Admin): Promise<string> {
  const token = randomHex(32);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare('DELETE FROM admin_sessions WHERE expires < ?').bind(now).run();
  await env.DB.prepare(
    'INSERT INTO admin_sessions (hash, login, email, expires) VALUES (?, ?, ?, ?)',
  )
    .bind(await hashToken(env, token), admin.login, admin.email, now + SESSION_TTL)
    .run();
  return `${SESSION}=${token}; Path=/; Max-Age=${SESSION_TTL}; HttpOnly; Secure; SameSite=Lax`;
}

export const clearAdminCookie = (): string =>
  `${SESSION}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export async function closeAdminSession(env: Env, request: Request): Promise<void> {
  const token = readCookie(request, SESSION);
  if (!token) return;
  await env.DB.prepare('DELETE FROM admin_sessions WHERE hash = ?')
    .bind(await hashToken(env, token))
    .run();
}

export async function currentAdmin(env: Env, request: Request): Promise<Admin | null> {
  const token = readCookie(request, SESSION);
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    'SELECT login, email FROM admin_sessions WHERE hash = ? AND expires > ?',
  )
    .bind(await hashToken(env, token), now)
    .first<Admin>();
  if (!row) return null;
  if (
    row.login.toLowerCase() !== allowedLogin(env) ||
    row.email.toLowerCase() !== allowedEmail(env)
  ) {
    return null;
  }
  return row;
}

export const stateCookie = (value: string): string =>
  `${STATE}=${value}; Path=/; Max-Age=${STATE_TTL}; HttpOnly; Secure; SameSite=Lax`;

export const clearStateCookie = (): string =>
  `${STATE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export const stateMatches = (request: Request, given: string): boolean => {
  const stored = readCookie(request, STATE);
  return /^[0-9a-f]{32}$/.test(stored) && same(stored, given);
};
