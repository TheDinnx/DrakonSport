import type { Env } from './env';
import { randomHex, toHex } from './security';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PERIOD = 30;
const encoder = new TextEncoder();

export function toBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function fromBase32(value: string): Uint8Array {
  const clean = value.replace(/[\s=-]/g, '').toUpperCase();
  const out: number[] = [];
  let bits = 0;
  let buffer = 0;
  for (const char of clean) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) continue;
    buffer = (buffer << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

const fromHex = (value: string): Uint8Array => {
  const out = new Uint8Array(value.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return out;
};

export const newSecret = (): string => toBase32(crypto.getRandomValues(new Uint8Array(20)));

export async function hotp(secret: Uint8Array, counter: number, digits = 6): Promise<string> {
  const buffer = new ArrayBuffer(8);
  const view = new DataView(buffer);
  view.setUint32(0, Math.floor(counter / 4294967296));
  view.setUint32(4, counter >>> 0);
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-1' }, false, [
    'sign',
  ]);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, buffer));
  const offset = mac[mac.length - 1] & 15;
  const value =
    ((mac[offset] & 0x7f) << 24) |
    (mac[offset + 1] << 16) |
    (mac[offset + 2] << 8) |
    mac[offset + 3];
  return String(value % 10 ** digits).padStart(digits, '0');
}

const equal = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

export async function checkTotp(
  secret: string,
  code: string,
  after: number,
  now = Date.now(),
): Promise<number | null> {
  if (!/^\d{6}$/.test(code)) return null;
  const key = fromBase32(secret);
  const current = Math.floor(now / 1000 / PERIOD);
  for (const drift of [0, -1, 1]) {
    const step = current + drift;
    if (step <= after) continue;
    if (equal(await hotp(key, step), code)) return step;
  }
  return null;
}

export const otpauthUri = (secret: string, email: string, issuer: string): string =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?${new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: String(PERIOD),
  }).toString()}`;

async function sealKey(env: Env): Promise<CryptoKey> {
  const material = await crypto.subtle.digest(
    'SHA-256',
    encoder.encode(`${env.SESSION_PEPPER}:totp-seal`),
  );
  return crypto.subtle.importKey('raw', material, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function sealSecret(env: Env, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await sealKey(env),
    encoder.encode(secret),
  );
  return `${toHex(iv)}.${toHex(cipher)}`;
}

export async function openSecret(env: Env, stored: string): Promise<string | null> {
  const [iv, cipher] = stored.split('.');
  if (!iv || !cipher) return null;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromHex(iv) },
      await sealKey(env),
      fromHex(cipher),
    );
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

export const newRecoveryCodes = (): string[] =>
  Array.from({ length: 8 }, () => `${randomHex(4)}-${randomHex(4)}`);
