import type { Env } from './env';

const STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users ( id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, pass TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, provider TEXT NOT NULL DEFAULT 'email', last_login INTEGER NOT NULL DEFAULT 0, totp_secret TEXT NOT NULL DEFAULT '', totp_enabled INTEGER NOT NULL DEFAULT 0, totp_last INTEGER NOT NULL DEFAULT 0 )`,
  `CREATE TABLE IF NOT EXISTS codes ( email TEXT NOT NULL, purpose TEXT NOT NULL, hash TEXT NOT NULL, expires INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (email, purpose) )`,
  `CREATE TABLE IF NOT EXISTS sessions ( hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL )`,
  `CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS admin_sessions ( hash TEXT PRIMARY KEY, login TEXT NOT NULL, email TEXT NOT NULL, expires INTEGER NOT NULL )`,
  `CREATE TABLE IF NOT EXISTS limits ( key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset INTEGER NOT NULL )`,
  `CREATE TABLE IF NOT EXISTS channels ( id TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL, logo TEXT NOT NULL DEFAULT '', grp TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0, enabled INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL )`,
  `CREATE INDEX IF NOT EXISTS channels_url ON channels (url)`,
  `CREATE TABLE IF NOT EXISTS user_profiles ( user_id TEXT NOT NULL, provider TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (user_id, provider) )`,
  `CREATE TABLE IF NOT EXISTS recovery_codes ( user_id TEXT NOT NULL, hash TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, hash) )`,
  `CREATE TABLE IF NOT EXISTS challenges ( hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0 )`,
  `CREATE TABLE IF NOT EXISTS vault ( name TEXT PRIMARY KEY, iv TEXT NOT NULL, cipher TEXT NOT NULL, updated INTEGER NOT NULL )`,
  `CREATE TABLE IF NOT EXISTS vault_meta ( key TEXT PRIMARY KEY, value TEXT NOT NULL )`,
  `CREATE TABLE IF NOT EXISTS vault_audit ( id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, who TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL )`,
];

const COLUMNS: [string, string][] = [
  ['provider', `ALTER TABLE users ADD COLUMN provider TEXT NOT NULL DEFAULT 'email'`],
  ['last_login', `ALTER TABLE users ADD COLUMN last_login INTEGER NOT NULL DEFAULT 0`],
  ['totp_secret', `ALTER TABLE users ADD COLUMN totp_secret TEXT NOT NULL DEFAULT ''`],
  ['totp_enabled', `ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0`],
  ['totp_last', `ALTER TABLE users ADD COLUMN totp_last INTEGER NOT NULL DEFAULT 0`],
];

const CHANNEL_COLUMNS: [string, string][] = [
  ['alt', `ALTER TABLE channels ADD COLUMN alt TEXT NOT NULL DEFAULT '[]'`],
  ['expires', `ALTER TABLE channels ADD COLUMN expires INTEGER NOT NULL DEFAULT 0`],
  ['days', `ALTER TABLE channels ADD COLUMN days INTEGER NOT NULL DEFAULT 127`],
];

let schemaReady = false;
let pepper = '';

export class NoDatabase extends Error {
  constructor() {
    super('no_database');
  }
}

async function ensureSchema(env: Env): Promise<void> {
  if (schemaReady) return;
  await env.DB.batch(STATEMENTS.map((statement) => env.DB.prepare(statement)));
  const info = await env.DB.prepare('PRAGMA table_info(users)').all<{ name: string }>();
  const have = new Set(info.results.map((row) => row.name));
  for (const [name, statement] of COLUMNS) {
    if (!have.has(name)) await env.DB.prepare(statement).run();
  }
  const channelInfo = await env.DB.prepare('PRAGMA table_info(channels)').all<{ name: string }>();
  const channelHave = new Set(channelInfo.results.map((row) => row.name));
  for (const [name, statement] of CHANNEL_COLUMNS) {
    if (!channelHave.has(name)) await env.DB.prepare(statement).run();
  }
  schemaReady = true;
}

const randomPepper = (): string =>
  [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function ensurePepper(env: Env): Promise<void> {
  if (env.SESSION_PEPPER) return;
  if (!pepper) {
    const row = await env.DB.prepare('SELECT value FROM vault_meta WHERE key = ?')
      .bind('pepper')
      .first<{ value: string }>();
    if (row?.value) pepper = row.value;
    else {
      await env.DB.prepare('INSERT OR IGNORE INTO vault_meta (key, value) VALUES (?, ?)')
        .bind('pepper', randomPepper())
        .run();
      const saved = await env.DB.prepare('SELECT value FROM vault_meta WHERE key = ?')
        .bind('pepper')
        .first<{ value: string }>();
      pepper = saved?.value || '';
    }
  }
  env.SESSION_PEPPER = pepper;
}

export async function bootstrap(env: Env): Promise<void> {
  if (!env.DB) throw new NoDatabase();
  await ensureSchema(env);
  await ensurePepper(env);
}
