import type { Env } from './env';
import { plainToken } from './provider';
import { seal, unseal } from './vault';

type Data = Record<string, unknown>;

const str = (value: unknown, max = 300): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const num = (value: unknown): number => (Number.isFinite(Number(value)) ? Number(value) : 0);

export interface GithubExtras {
  repos: any[];
  orgs: any[];
  socials: any[];
  emails: any[];
}

export const githubProfile = (user: any, extras: GithubExtras): Data => ({
  id: num(user?.id),
  login: str(user?.login, 60),
  name: str(user?.name, 120),
  avatar: str(user?.avatar_url, 400),
  url: str(user?.html_url, 200),
  bio: str(user?.bio, 400),
  company: str(user?.company, 120),
  blog: str(user?.blog, 200),
  location: str(user?.location, 120),
  twitter: str(user?.twitter_username, 60),
  hireable: Boolean(user?.hireable),
  followers: num(user?.followers),
  following: num(user?.following),
  repos: num(user?.public_repos),
  gists: num(user?.public_gists),
  created: str(user?.created_at, 40),
  updated: str(user?.updated_at, 40),
  emails: extras.emails
    .filter((item) => item?.verified)
    .map((item) => str(item.email, 254))
    .slice(0, 6),
  topRepos: extras.repos.slice(0, 8).map((repo) => ({
    name: str(repo?.name, 100),
    description: str(repo?.description, 200),
    stars: num(repo?.stargazers_count),
    forks: num(repo?.forks_count),
    language: str(repo?.language, 40),
    url: str(repo?.html_url, 200),
    fork: Boolean(repo?.fork),
  })),
  orgs: extras.orgs.slice(0, 12).map((org) => ({
    login: str(org?.login, 60),
    avatar: str(org?.avatar_url, 400),
  })),
  socials: extras.socials.slice(0, 8).map((item) => ({
    provider: str(item?.provider, 40),
    url: str(item?.url, 200),
  })),
});

export const googleProfile = (info: any): Data => ({
  id: str(info?.sub, 60),
  name: str(info?.name, 120),
  givenName: str(info?.given_name, 80),
  familyName: str(info?.family_name, 80),
  avatar: str(info?.picture, 400),
  email: str(info?.email, 254),
  emailVerified: info?.email_verified === true,
  locale: str(info?.locale, 20),
  domain: str(info?.hd, 120),
});

export async function saveProfile(
  env: Env,
  userId: string,
  provider: 'github' | 'google',
  data: Data,
): Promise<void> {
  await env.DB.prepare(
    'INSERT OR REPLACE INTO user_profiles (user_id, provider, data, updated) VALUES (?, ?, ?, ?)',
  )
    .bind(userId, provider, JSON.stringify(data), Math.floor(Date.now() / 1000))
    .run();
}

const REFRESH_AFTER = 3600;
const SEAL_NAME = 'GOOGLE_REFRESH';

type Sealed = { iv: string; cipher: string };

const storedGoogle = async (env: Env, userId: string) => {
  const row = await env.DB.prepare(
    "SELECT data, updated FROM user_profiles WHERE user_id = ? AND provider = 'google'",
  )
    .bind(userId)
    .first<{ data: string; updated: number }>();
  return row ? { data: JSON.parse(row.data) as Data, updated: row.updated } : null;
};

export async function saveGoogleLogin(env: Env, userId: string, info: any, token?: string): Promise<void> {
  let refresh: unknown;
  if (token && env.VAULT_KEY && env.VAULT_KEY.length >= 32) refresh = await seal(env, SEAL_NAME, token);
  else refresh = (await storedGoogle(env, userId).catch(() => null))?.data.refresh;
  await saveProfile(env, userId, 'google', { ...googleProfile(info), refresh });
}

async function refreshGoogle(env: Env, userId: string): Promise<void> {
  const stored = await storedGoogle(env, userId);
  const sealed = stored?.data.refresh as Sealed | undefined;
  if (!stored || !sealed || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return;
  if (Math.floor(Date.now() / 1000) - stored.updated < REFRESH_AFTER) return;

  const exchange = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: await unseal(env, SEAL_NAME, sealed),
      grant_type: 'refresh_token',
    }).toString(),
    signal: AbortSignal.timeout(5000),
  });
  const granted = (await exchange.json().catch(() => ({}))) as { access_token?: string; error?: string };
  let next: Data = stored.data;
  if (granted.access_token) {
    const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${granted.access_token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) next = { ...googleProfile(await response.json()), refresh: sealed };
  } else if (granted.error === 'invalid_grant') {
    next = { ...stored.data, refresh: undefined };
  }
  await saveProfile(env, userId, 'google', next);
}

const freshAvatar = (env: Env, value: unknown): string | null => {
  if (typeof value === 'string' && value.startsWith('https://avatars.githubusercontent.com/')) {
    const url = new URL(value);
    url.searchParams.set('t', String(Math.floor(Date.now() / 1000 / REFRESH_AFTER)));
    return plainToken(env, url.href);
  }
  return plainToken(env, value);
};

const withAvatar = (env: Env, data: Data): Data => {
  const next: Data = { ...data, avatar: freshAvatar(env, data.avatar) };
  delete next.refresh;
  if (Array.isArray(data.orgs)) {
    next.orgs = data.orgs.map((org: any) => ({ ...org, avatar: freshAvatar(env, org.avatar) }));
  }
  return next;
};

export async function loadProfiles(env: Env, userId: string) {
  await refreshGoogle(env, userId).catch(() => undefined);
  const rows = await env.DB.prepare(
    'SELECT provider, data, updated FROM user_profiles WHERE user_id = ? ORDER BY provider',
  )
    .bind(userId)
    .all<{ provider: string; data: string; updated: number }>();
  return rows.results.map((row) => {
    let parsed: Data = {};
    try {
      parsed = JSON.parse(row.data) as Data;
    } catch {
      parsed = {};
    }
    return { provider: row.provider, updated: row.updated, data: withAvatar(env, parsed) };
  });
}
