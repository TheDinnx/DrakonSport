import type { Env } from './env';
import { digest, same, toHex } from './security';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const NAME = /^[A-Z][A-Z0-9_]{1,63}$/;

export const PROTECTED = new Set([
  'VAULT_KEY',
  'DEV_PASSPHRASE',
  'GITHUB_CLIENT_SECRET',
  'ADMIN_GITHUB_LOGIN',
  'ADMIN_GITHUB_EMAIL',
  'SESSION_PEPPER',
  'CLOUDFLARE_API_TOKEN',
]);

export const CATALOG: { name: string; label: string }[] = [
  { name: 'GITHUB_TOKEN', label: 'GitHub' },
  { name: 'GOOGLE_API_KEY', label: 'Google API key' },
  { name: 'GOOGLE_CLIENT_ID', label: 'Google client ID' },
  { name: 'GOOGLE_CLIENT_SECRET', label: 'Google client secret' },
  { name: 'BREVO_API_KEY', label: 'Brevo' },
  { name: 'CLOUDFLARE_API_TOKEN', label: 'Cloudflare' },
];

const COOKIE = '__Host-dv';
const WINDOW = 60 * 30;

export const ready = (env: Env): boolean =>
  Boolean(env.VAULT_KEY && env.VAULT_KEY.length >= 32 && env.DEV_PASSPHRASE);

const base64 = (bytes: Uint8Array): string => {
  let out = '';
  for (const byte of bytes) out += String.fromCharCode(byte);
  return btoa(out);
};

const unbase64 = (value: string): Uint8Array =>
  Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

async function master(env: Env): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(env.VAULT_KEY), 'HKDF', false, [
    'deriveKey',
  ]);
}

async function aesKey(env: Env): Promise<CryptoKey> {
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: encoder.encode('drakonsport:vault'),
      info: encoder.encode('aes'),
    },
    await master(env),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function macKey(env: Env): Promise<CryptoKey> {
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: encoder.encode('drakonsport:vault'),
      info: encoder.encode('mac'),
    },
    await master(env),
    { name: 'HMAC', hash: 'SHA-256', length: 256 },
    false,
    ['sign'],
  );
}

export async function seal(env: Env, name: string, value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(name) },
    await aesKey(env),
    encoder.encode(value),
  );
  return { iv: base64(iv), cipher: base64(new Uint8Array(cipher)) };
}

export async function unseal(
  env: Env,
  name: string,
  row: { iv: string; cipher: string },
): Promise<string> {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: unbase64(row.iv), additionalData: encoder.encode(name) },
    await aesKey(env),
    unbase64(row.cipher),
  );
  return decoder.decode(plain);
}

export async function passphraseMatches(env: Env, given: string): Promise<boolean> {
  const [a, b] = await Promise.all([digest(given), digest(env.DEV_PASSPHRASE || '')]);
  return same(a, b);
}

const sign = async (env: Env, payload: string): Promise<string> =>
  toHex(await crypto.subtle.sign('HMAC', await macKey(env), encoder.encode(payload)));

export async function unlockCookie(env: Env, userId: string): Promise<string> {
  const expires = Math.floor(Date.now() / 1000) + WINDOW;
  const signature = await sign(env, `${userId}.${expires}`);
  return `${COOKIE}=${expires}.${signature}; Path=/; Max-Age=${WINDOW}; HttpOnly; Secure; SameSite=Strict`;
}

export const lockCookie = (): string =>
  `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

export async function isUnlocked(env: Env, request: Request, userId: string): Promise<boolean> {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name !== COOKIE) continue;
    const [expires, signature] = rest.join('=').split('.');
    if (!expires || !signature || Number(expires) < Date.now() / 1000) return false;
    return same(await sign(env, `${userId}.${expires}`), signature);
  }
  return false;
}

export async function record(env: Env, who: string, action: string, target: string): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare('INSERT INTO vault_audit (at, who, action, target) VALUES (?, ?, ?, ?)')
    .bind(now, who, action, target)
    .run();
  await env.DB.prepare(
    'DELETE FROM vault_audit WHERE id NOT IN (SELECT id FROM vault_audit ORDER BY id DESC LIMIT 200)',
  ).run();
}
