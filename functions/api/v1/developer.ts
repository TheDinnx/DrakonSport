import type { Env } from '../../core/env';

const FALLBACK = 'TheDinnx';

const githubAvatar = (value: string | undefined): string | null => {
  try {
    const url = new URL(value || '');
    if (url.protocol !== 'https:' || url.hostname !== 'avatars.githubusercontent.com') return null;
    url.searchParams.set('s', '160');
    return url.href;
  } catch {
    return null;
  }
};

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const login = /^[A-Za-z0-9-]{1,39}$/.test(env.DEVELOPER_GITHUB || '') ? (env.DEVELOPER_GITHUB as string) : FALLBACK;
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=1800',
    'X-Content-Type-Options': 'nosniff',
  };
  try {
    const response = await fetch(`https://api.github.com/users/${login}`, {
      headers: { 'User-Agent': 'drakon-sport', Accept: 'application/vnd.github+json' },
      cf: { cacheTtl: 3600, cacheEverything: true },
    } as RequestInit);
    if (!response.ok) throw new Error('upstream');
    const body = (await response.json()) as {
      name?: string | null;
      login?: string;
      bio?: string | null;
      avatar_url?: string;
    };
    return new Response(
      JSON.stringify({
        name: (body.name || '').slice(0, 80),
        login: (body.login || login).slice(0, 39),
        bio: (body.bio || '').slice(0, 300),
        avatar: githubAvatar(body.avatar_url),
        url: `https://github.com/${body.login || login}`,
      }),
      { headers },
    );
  } catch {
    return new Response(
      JSON.stringify({ name: '', login, bio: '', avatar: null, url: `https://github.com/${login}` }),
      { headers: { ...headers, 'Cache-Control': 'public, max-age=60' } },
    );
  }
};
