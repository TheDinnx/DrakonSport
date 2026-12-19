import type { Env } from '../core/env';
import { clientIp, readJson, reply, text } from '../core/http';
import { allow } from '../core/security';
import { currentAdmin } from '../core/admin-session';
import {
  CATALOG,
  isUnlocked,
  lockCookie,
  NAME,
  passphraseMatches,
  PROTECTED,
  ready,
  record,
  seal,
  unlockCookie,
  unseal,
} from '../core/vault';
import { page } from './vault-page';

interface Row {
  name: string;
  iv: string;
  cipher: string;
  updated: number;
}

const fail = (status: number, code: string): Response => reply({ error: code }, status);

const pageHeaders = (nonce: string): Record<string, string> => ({
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
});

const meta = async (env: Env, key: string): Promise<string> => {
  const row = await env.DB.prepare('SELECT value FROM vault_meta WHERE key = ?')
    .bind(key)
    .first<{ value: string }>();
  return row?.value || '';
};

const setMeta = (env: Env, key: string, value: string) =>
  env.DB.prepare('INSERT OR REPLACE INTO vault_meta (key, value) VALUES (?, ?)')
    .bind(key, value)
    .run();

const read = async (env: Env, name: string): Promise<string | null> => {
  const row = await env.DB.prepare('SELECT name, iv, cipher, updated FROM vault WHERE name = ?')
    .bind(name)
    .first<Row>();
  return row ? unseal(env, name, row) : null;
};

const cloudflare = async (
  token: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<{ ok: boolean; status: number }> => {
  try {
    const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await response.json().catch(() => ({}))) as { success?: boolean };
    return { ok: response.ok && data.success !== false, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
};

async function state(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare('SELECT name, updated FROM vault ORDER BY name').all<{
    name: string;
    updated: number;
  }>();
  const stored = new Map(results.map((row) => [row.name, row.updated]));
  const slots = CATALOG.map((slot) => ({
    ...slot,
    set: stored.has(slot.name),
    updated: stored.get(slot.name) ?? 0,
    protected: PROTECTED.has(slot.name),
  }));
  for (const [name, updated] of stored) {
    if (!CATALOG.some((slot) => slot.name === name)) {
      slots.push({ name, label: name, set: true, updated, protected: PROTECTED.has(name) });
    }
  }
  const audit = await env.DB.prepare(
    'SELECT at, who, action, target FROM vault_audit ORDER BY id DESC LIMIT 15',
  ).all();
  return reply({
    unlocked: true,
    slots,
    target: { account: await meta(env, 'account'), project: await meta(env, 'project') },
    audit: audit.results,
  });
}

export const onRequest: PagesFunction<Env> = async ({ request, env, params, next }) => {
  try {
    if (!ready(env)) return next();
    const admin = await currentAdmin(env, request);
    if (!admin) return next();

    const raw = params.path;
    const segments = (Array.isArray(raw) ? raw : raw ? [raw] : []).map(String);

    if (segments.length === 0) {
      if (request.method !== 'GET') return next();
      const nonce = crypto.randomUUID().replace(/-/g, '');
      return new Response(page(nonce), { headers: pageHeaders(nonce) });
    }

    if (segments[0] !== 'api' || segments.length < 2) return next();
    const route = segments[1];
    if (request.headers.get('X-Dev') !== '1') return next();
    if (request.method !== 'GET' && request.headers.get('Sec-Fetch-Site') === 'cross-site') {
      return next();
    }
    if (request.method !== 'GET' && request.headers.get('Origin') !== new URL(request.url).origin) {
      return fail(403, 'origin');
    }
    if (!(await allow(env, `dev:${admin.login}:${clientIp(request)}`, 120, 300))) {
      return fail(429, 'slow_down');
    }

    if (route === 'unlock' && request.method === 'POST') {
      if (!(await allow(env, `devpass:${admin.login}`, 5, 900))) return fail(429, 'locked');
      const body = await readJson<{ passphrase?: string }>(request);
      const given = text(body?.passphrase, 256);
      if (!given || !(await passphraseMatches(env, given))) {
        await record(env, admin.email, 'unlock_failed', '-');
        return fail(401, 'denied');
      }
      await record(env, admin.email, 'unlock', '-');
      return reply({ ok: true }, 200, { 'Set-Cookie': await unlockCookie(env, admin.login) });
    }

    if (route === 'lock' && request.method === 'POST') {
      await record(env, admin.email, 'lock', '-');
      return reply({ ok: true }, 200, { 'Set-Cookie': lockCookie() });
    }

    if (!(await isUnlocked(env, request, admin.login))) {
      return route === 'state' ? reply({ unlocked: false }) : fail(401, 'locked');
    }

    if (route === 'state' && request.method === 'GET') return await state(env);

    if (route === 'secret' && request.method === 'PUT') {
      const body = await readJson<{ name?: string; value?: string }>(request);
      const name = text(body?.name, 64);
      const value = typeof body?.value === 'string' ? body.value.trim() : '';
      if (!NAME.test(name) || value.length < 1 || value.length > 4096) return fail(400, 'invalid');
      const sealed = await seal(env, name, value);
      await env.DB.prepare(
        'INSERT OR REPLACE INTO vault (name, iv, cipher, updated) VALUES (?, ?, ?, ?)',
      )
        .bind(name, sealed.iv, sealed.cipher, Math.floor(Date.now() / 1000))
        .run();
      await record(env, admin.email, 'save', name);
      return reply({ ok: true });
    }

    if (route === 'secret' && request.method === 'DELETE') {
      const body = await readJson<{ name?: string }>(request);
      const name = text(body?.name, 64);
      if (!NAME.test(name)) return fail(400, 'invalid');
      await env.DB.prepare('DELETE FROM vault WHERE name = ?').bind(name).run();
      await record(env, admin.email, 'remove', name);
      return reply({ ok: true });
    }

    if (route === 'target' && request.method === 'PUT') {
      const body = await readJson<{ account?: string; project?: string }>(request);
      const account = text(body?.account, 64).toLowerCase();
      const project = text(body?.project, 64).toLowerCase();
      if (!/^[0-9a-f]{32}$/.test(account) || !/^[a-z0-9][a-z0-9-]{0,57}$/.test(project)) {
        return fail(400, 'invalid');
      }
      await setMeta(env, 'account', account);
      await setMeta(env, 'project', project);
      await record(env, admin.email, 'target', project);
      return reply({ ok: true });
    }

    if (route === 'verify' && request.method === 'POST') {
      const token = await read(env, 'CLOUDFLARE_API_TOKEN');
      const account = await meta(env, 'account');
      if (!token) return fail(400, 'no_token');
      const path = account ? `/accounts/${account}/tokens/verify` : '/user/tokens/verify';
      const result = await cloudflare(token, 'GET', path);
      await record(env, admin.email, 'verify', result.ok ? 'ok' : String(result.status));
      return reply({ ok: result.ok, status: result.status });
    }

    if (route === 'sync' && request.method === 'POST') {
      const token = await read(env, 'CLOUDFLARE_API_TOKEN');
      const account = await meta(env, 'account');
      const project = await meta(env, 'project');
      if (!token || !account || !project) return fail(400, 'not_ready');
      const { results } = await env.DB.prepare(
        'SELECT name, iv, cipher, updated FROM vault',
      ).all<Row>();
      const vars: Record<string, { type: string; value: string }> = {};
      for (const row of results) {
        if (PROTECTED.has(row.name)) continue;
        vars[row.name] = { type: 'secret_text', value: await unseal(env, row.name, row) };
      }
      const names = Object.keys(vars);
      if (names.length === 0) return fail(400, 'empty');
      const result = await cloudflare(
        token,
        'PATCH',
        `/accounts/${account}/pages/projects/${project}`,
        {
          deployment_configs: { production: { env_vars: vars } },
        },
      );
      await record(
        env,
        admin.email,
        'sync',
        result.ok ? String(names.length) : `failed ${result.status}`,
      );
      return result.ok
        ? reply({ ok: true, names })
        : reply({ ok: false, status: result.status }, 502);
    }

    return next();
  } catch {
    return next();
  }
};
