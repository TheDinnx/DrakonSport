import type { Env } from './env';

const encoder = new TextEncoder();

export const toHex = (bytes: ArrayBuffer | Uint8Array): string =>
  [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

const fromHex = (value: string): Uint8Array => {
  const out = new Uint8Array(value.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return out;
};

export const randomHex = (size: number): string =>
  toHex(crypto.getRandomValues(new Uint8Array(size)));

export async function digest(value: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
}

export const same = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

const ROUNDS = 100000;

async function derive(password: string, salt: Uint8Array, rounds: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds },
    key,
    256,
  );
  return toHex(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `p1$${ROUNDS}$${toHex(salt)}$${await derive(password, salt, ROUNDS)}`;
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [tag, rounds, salt, hash] = stored.split('$');
  if (tag !== 'p1' || !rounds || !salt || !hash) return false;
  return same(await derive(password, fromHex(salt), Number(rounds)), hash);
}

export function makeCode(): string {
  const limit = 4294967296 - (4294967296 % 1000000);
  const buffer = new Uint32Array(1);
  do crypto.getRandomValues(buffer);
  while (buffer[0] >= limit);
  return String(buffer[0] % 1000000).padStart(6, '0');
}

export const codeHash = (env: Env, email: string, purpose: string, code: string): Promise<string> =>
  digest(`${env.SESSION_PEPPER}:${email}:${purpose}:${code}`);

export async function allow(
  env: Env,
  key: string,
  max: number,
  windowSec: number,
): Promise<boolean> {
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare('SELECT count, reset FROM limits WHERE key = ?')
    .bind(key)
    .first<{ count: number; reset: number }>();
  if (!row || row.reset <= now) {
    await env.DB.prepare('INSERT OR REPLACE INTO limits (key, count, reset) VALUES (?, 1, ?)')
      .bind(key, now + windowSec)
      .run();
    return true;
  }
  if (row.count >= max) return false;
  await env.DB.prepare('UPDATE limits SET count = count + 1 WHERE key = ?').bind(key).run();
  return true;
}
