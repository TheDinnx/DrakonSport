export const reply = (
  body: unknown,
  status = 200,
  headers: Record<string, string | string[]> = {},
): Response => {
  const out = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  for (const [name, value] of Object.entries(headers)) {
    if (Array.isArray(value)) for (const item of value) out.append(name, item);
    else out.set(name, value);
  }
  return new Response(JSON.stringify(body), { status, headers: out });
};

export const redirect = (location: string, cookies: string[] = []): Response => {
  const out = new Headers({ Location: location, 'Cache-Control': 'no-store' });
  for (const cookie of cookies) out.append('Set-Cookie', cookie);
  return new Response(null, { status: 302, headers: out });
};

export const sameOrigin = (request: Request): boolean => {
  const origin = request.headers.get('Origin');
  return origin === null || origin === new URL(request.url).origin;
};

export async function readJson<T extends Record<string, unknown>>(
  request: Request,
): Promise<T | null> {
  if (!(request.headers.get('Content-Type') || '').includes('application/json')) return null;
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? (body as T) : null;
  } catch {
    return null;
  }
}

export const clientIp = (request: Request): string =>
  request.headers.get('CF-Connecting-IP') || 'local';

export const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

export const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
