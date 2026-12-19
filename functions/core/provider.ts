import { baseQuery, type Env, type Lang } from './env';

export class UpstreamError extends Error {
  constructor(readonly status: number) {
    super('upstream');
  }
}

const TIMEOUT_MS = 8000;

const origin = (value: string | undefined): string => (value || '').replace(/\/+$/, '');

export const configured = (env: Env): boolean => Boolean(origin(env.DATA_ORIGIN));

export async function pull<T = any>(
  env: Env,
  path: string,
  lang: Lang,
  extra: Record<string, string> = {},
): Promise<T> {
  const base = origin(env.DATA_ORIGIN);
  const query = baseQuery(env, lang);
  for (const [key, value] of Object.entries(extra)) query.set(key, value);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': lang,
    Referer: `${base}/`,
  };
  if (env.UPSTREAM_UA) headers['User-Agent'] = env.UPSTREAM_UA;
  const target = `${base}/${path}?${query.toString()}`;
  let response: Response | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      response = await fetch(target, {
        headers,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cf: { cacheTtlByStatus: { '200-299': 10, '300-599': 0 }, cacheEverything: true },
      } as RequestInit);
      if (response.status < 500) break;
    } catch {
      response = null;
    }
  }
  if (!response) throw new UpstreamError(0);
  if (!response.ok) throw new UpstreamError(response.status);
  return (await response.json()) as T;
}

const MEDIA_KINDS: Record<string, string> = {
  team: 'Competitors',
  league: 'Competitions',
  player: 'Athletes',
  venue: 'Venues',
};

export async function pullMedia(
  env: Env,
  kind: string,
  id: string,
  size: number,
): Promise<Response | null> {
  const folder = MEDIA_KINDS[kind];
  const base = origin(env.MEDIA_ORIGIN);
  if (!folder || !base || !/^\d{1,9}$/.test(id)) return null;
  const px = Math.min(Math.max(size || 64, 24), 512);
  return fetch(`${base}/image/upload/f_auto,w_${px},h_${px},q_auto,c_limit/v1/${folder}/${id}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
}

export async function pullRawMedia(env: Env, encodedPath: string): Promise<Response | null> {
  const base = origin(env.MEDIA_ORIGIN);
  if (!base) return null;
  try {
    const path = atob(encodedPath.replace(/-/g, '+').replace(/_/g, '/'));
    if (!path.startsWith('/') || path.includes('..') || path.length > 400) return null;
    return await fetch(`${base}${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    return null;
  }
}

export const mediaToken = (env: Env, url: unknown): string | null => {
  const base = origin(env.MEDIA_ORIGIN);
  if (typeof url !== 'string' || !base || !url.startsWith(`${base}/`)) return null;
  const path = url.slice(base.length);
  return btoa(path).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
