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
  lean = false,
): Promise<T> {
  const base = origin(env.DATA_ORIGIN);
  const full = baseQuery(env, lang);
  const query = lean
    ? new URLSearchParams({
        AppVersion: '1482',
        AppType: '2',
        lang: full.get('lang') || '1',
        tz: full.get('tz') || '18',
      })
    : full;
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
  country: 'Countries',
};

export async function pullTable<T = any>(env: Env, lang: Lang, comp: string): Promise<T> {
  const plans: Array<[Lang, boolean]> = [
    [lang, false],
    [lang, true],
    ['ar', true],
  ];
  let failure: unknown = null;
  let empty: T | null = null;
  for (const [tongue, lean] of plans) {
    try {
      const data = await pull<any>(
        env,
        'Data/Competitions/Tables/',
        tongue,
        { competitions: comp },
        lean,
      );
      if ((data?.Tables || []).some((table: any) => table?.TableRows?.length)) return data as T;
      empty = data as T;
    } catch (error) {
      failure = error;
    }
  }
  if (empty) return empty;
  throw failure instanceof Error ? failure : new UpstreamError(0);
}

export async function pullMedia(
  env: Env,
  kind: string,
  id: string,
  size: number,
): Promise<Response | null> {
  const folder = MEDIA_KINDS[kind];
  const base = origin(env.MEDIA_ORIGIN);
  if (!folder || !base || !/^\d{1,9}$/.test(id)) return null;
  const ceiling = kind === 'player' ? 2160 : 512;
  const px = Math.min(Math.max(size || 64, 24), ceiling);
  const quality = px > 512 ? 'q_auto:best' : 'q_auto';
  return fetch(
    `${base}/image/upload/f_auto,w_${px},h_${px},${quality},c_limit/v1/${folder}/${id}`,
    { signal: AbortSignal.timeout(TIMEOUT_MS) },
  ).catch(() => null);
}

const PRIVATE_HOST =
  /^(localhost|.*\.local|.*\.internal|\d{1,3}(\.\d{1,3}){3}|\[.*\])$/i;

const safeRemote = (value: string): URL | null => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    if (url.username || url.password || PRIVATE_HOST.test(url.hostname)) return null;
    if (url.href.length > 600) return null;
    return url;
  } catch {
    return null;
  }
};

export async function pullRawMedia(env: Env, encodedPath: string): Promise<Response | null> {
  const base = origin(env.MEDIA_ORIGIN);
  try {
    const decoded = atob(encodedPath.replace(/-/g, '+').replace(/_/g, '/'));
    if (decoded.startsWith('https://')) {
      const remote = safeRemote(decoded);
      if (!remote) return null;
      const response = await fetch(remote.href, {
        headers: { Accept: 'image/avif,image/webp,image/png,image/jpeg', Referer: `${remote.origin}/` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const type = response.headers.get('Content-Type') || '';
      return response.ok && type.startsWith('image/') ? response : null;
    }
    if (!base) return null;
    if (!decoded.startsWith('/') || decoded.includes('..') || decoded.length > 400) return null;
    return await fetch(`${base}${decoded}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    return null;
  }
}

const encodeToken = (value: string): string =>
  btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const mediaToken = (env: Env, url: unknown): string | null => {
  if (typeof url !== 'string' || !url) return null;
  const base = origin(env.MEDIA_ORIGIN);
  const value = url.trim();
  if (base && value.startsWith(`${base}/`)) return encodeToken(value.slice(base.length));
  if (base && value.startsWith('/') && !value.startsWith('//')) return encodeToken(value);
  const full = value.startsWith('//') ? `https:${value}` : value.replace(/^http:\/\//i, 'https://');
  return safeRemote(full) ? encodeToken(full) : null;
};

export async function pullFirst<T>(
  env: Env,
  lang: Lang,
  plans: Array<[string, Record<string, string>]>,
  accept: (data: any) => T | null,
): Promise<T | null> {
  try {
    return await Promise.any(
      plans.map(async ([path, extra]) => {
        const data = await pull<any>(env, path, lang, extra);
        const shaped = accept(data);
        if (shaped === null) throw new Error('unusable');
        return shaped;
      }),
    );
  } catch {
    return null;
  }
}

export const aliases = (value: string, names: string[]): Record<string, string> =>
  Object.fromEntries(names.map((name) => [name, value]));
