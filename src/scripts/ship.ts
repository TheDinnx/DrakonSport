import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { gitWithToken } from './lib/git.ts';

const OWNER = process.env.GH_OWNER || 'TheDinnx';
const OLD_NAME = process.env.GH_OLD_REPO || 'EmpireSport';
const NAME = process.env.GH_REPO || 'DrakonSport';
const DIST_NAME = process.env.GH_DIST_REPO || `${NAME}-Dist`;
const TOKEN = process.env.GITHUB_TOKEN || '';
const ROOT = join(import.meta.dirname, '..', '..');
const args = process.argv.slice(2);
const PUBLIC = args.includes('--public');
const DRY = args.includes('--dry');
const SKIP_RELEASE = args.includes('--no-release');

const TOPICS = [
  'football',
  'soccer',
  'live-scores',
  'sports',
  'cloudflare-pages',
  'cloudflare-workers',
  'cloudflare-d1',
  'react',
  'typescript',
  'vite',
  'bun',
  'hls',
  'pwa-ready',
  'rtl',
  'i18n',
  'arabic',
  'dashboard',
  'responsive',
  'open-source',
];

const SKIP = new Set(['node_modules', 'dist', '.wrangler', '.git', '.dev.vars', '.env', 'scripts']);
const CODE = /\.(ts|tsx|css|html|toml|sql)$/;
const TRAILING = /\s\/\/\s|\/\*|<!--/;

const fail = (message: string): never => {
  console.error(`\n✖ ${message}`);
  process.exit(1);
};

const run = (command: string, params: string[], cwd = ROOT): string =>
  execFileSync(command, params, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

const step = (command: string, params: string[]): void => {
  execFileSync(command, params, { cwd: ROOT, stdio: 'inherit' });
};

const remote = (repo: string): string => `https://github.com/${OWNER}/${repo}.git`;

const gitAuth = (cwd: string, ...params: string[]): string =>
  gitWithToken(
    TOKEN,
    ['-c', `user.name=${OWNER}`, '-c', `user.email=${OWNER}@users.noreply.github.com`, ...params],
    cwd,
  );

async function api<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; data: T }> {
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T;
  return { status: response.status, data };
}

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

function auditComments(): void {
  const offenders: string[] = [];
  for (const file of walk(ROOT)) {
    if (!CODE.test(file) || file.endsWith('ship.ts')) continue;
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, index) => {
        const lineComment = file.endsWith('.css')
          ? false
          : /^\s*(\/\/|\*\/|\* )/.test(line) || /^\s*--\s/.test(line);
        if (lineComment || TRAILING.test(line.replace(/https?:\/\/\S*/g, ''))) {
          offenders.push(`${relative(ROOT, file)}:${index + 1}`);
        }
      });
  }
  if (offenders.length) fail(`comments found:\n${offenders.join('\n')}`);
}

function ensureClean(): void {
  if (run('git', ['status', '--porcelain']).trim()) {
    fail('uncommitted changes found. Commit them with a message like feat(scope): what you did');
  }
}

function joinRemoteHistory(): void {
  try {
    gitAuth(ROOT, 'fetch', remote(NAME), '+main:refs/remotes/origin/main');
  } catch {
    return;
  }
  try {
    run('git', ['merge-base', 'HEAD', 'refs/remotes/origin/main']);
  } catch {
    run('git', [
      'merge',
      '--allow-unrelated-histories',
      '-s',
      'ours',
      'refs/remotes/origin/main',
      '-m',
      'chore(merge): keep local source and record remote history',
    ]);
    console.log('✔ remote history linked');
  }
}

function pushSnapshot(repo: string, source: string, message: string): void {
  const work = mkdtempSync(join(tmpdir(), 'drakon-'));
  try {
    try {
      gitAuth(tmpdir(), 'clone', remote(repo), work);
      for (const entry of readdirSync(work)) {
        if (entry !== '.git') rmSync(join(work, entry), { recursive: true, force: true });
      }
    } catch {
      run('git', ['init', '-b', 'main', work]);
      run('git', ['remote', 'add', 'origin', remote(repo)], work);
    }
    for (const entry of readdirSync(source)) {
      cpSync(join(source, entry), join(work, entry), { recursive: true });
    }
    run('git', ['add', '-A'], work);
    if (!run('git', ['status', '--porcelain'], work).trim()) return;
    gitAuth(work, 'commit', '-m', message);
    gitAuth(work, 'push', '-u', 'origin', 'HEAD');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const describe = (data: unknown): string => {
  const message = (data as { message?: string } | null)?.message;
  return message ? ` (${message})` : '';
};

async function ensureIdentity(): Promise<void> {
  const me = await api<{ login?: string; message?: string }>('GET', '/user');
  if (me.status === 401) fail('GITHUB_TOKEN is invalid or expired. Create a new token and update .env');
  if (me.status >= 300) fail(`GitHub rejected the token (${me.status})${describe(me.data)}`);
  if (me.data.login && me.data.login.toLowerCase() !== OWNER.toLowerCase()) {
    fail(`the token belongs to ${me.data.login} but GH_OWNER is ${OWNER}`);
  }
  console.log(`✔ signed in to GitHub as ${me.data.login}`);
}

async function ensureRepo(name: string, create: Record<string, unknown>): Promise<void> {
  const found = await api('GET', `/repos/${OWNER}/${name}`);
  if (found.status === 200) return;
  if (found.status !== 404) fail(`could not read ${name} (${found.status})${describe(found.data)}`);
  const created = await api('POST', '/user/repos', { name, ...create });
  if (created.status < 300) {
    console.log(`✔ ${name} created`);
    return;
  }
  const exists = created.status === 422;
  fail(
    exists
      ? `${name} already exists but this token cannot see it. Give the token access to ${OWNER}/${name} with Contents and Administration read and write, or use a classic token with the repo scope`
      : `could not create ${name} (${created.status})${describe(created.data)}. Fine-grained tokens cannot create repositories; use a classic token with the repo scope`,
  );
}

async function publish(): Promise<void> {
  await ensureIdentity();

  const found = await api('GET', `/repos/${OWNER}/${NAME}`);
  if (found.status === 404) {
    const renamed = await api('PATCH', `/repos/${OWNER}/${OLD_NAME}`, {
      name: NAME,
      private: !PUBLIC,
    });
    if (renamed.status < 300) console.log(`✔ ${OLD_NAME} renamed to ${NAME}`);
    else await ensureRepo(NAME, { private: !PUBLIC });
  } else if (found.status === 200) console.log(`✔ ${NAME} already exists`);
  else fail(`could not read ${NAME} (${found.status})${describe(found.data)}`);

  await api('PATCH', `/repos/${OWNER}/${NAME}`, {
    description:
      'Drakon Sport is a live football hub: real-time scores, fixtures, standings, a full match center with lineups and stats, news and live channels. English and Arabic with full RTL, animated themes and seasonal effects. React 19, TypeScript and Vite on Cloudflare Pages, Functions and D1.',
    homepage: `https://${process.env.CF_PROJECT || 'dspn'}.pages.dev`,
    has_issues: true,
    has_wiki: false,
  });

  await api('PUT', `/repos/${OWNER}/${NAME}/topics`, { names: TOPICS });
  console.log(`✔ ${TOPICS.length} topics set`);

  joinRemoteHistory();
  gitAuth(ROOT, 'push', remote(NAME), 'HEAD:main', '--follow-tags');
  console.log(`✔ commits and tags pushed to ${OWNER}/${NAME}`);

  await ensureRepo(DIST_NAME, {
    private: true,
    description: 'Sealed production build of DrakonSport',
    auto_init: false,
  });

  const version = (
    JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }
  ).version;
  const bundle = mkdtempSync(join(tmpdir(), 'drakon-dist-'));
  try {
    cpSync(join(ROOT, 'dist'), join(bundle, 'dist'), { recursive: true });
    cpSync(join(ROOT, 'functions'), join(bundle, 'functions'), { recursive: true });
    cpSync(join(ROOT, 'schema.sql'), join(bundle, 'schema.sql'));
    cpSync(join(ROOT, 'wrangler.toml'), join(bundle, 'wrangler.toml'));
    pushSnapshot(DIST_NAME, bundle, `chore(build): sealed build v${version}`);
  } finally {
    rmSync(bundle, { recursive: true, force: true });
  }
  console.log(`✔ sealed build pushed to private ${OWNER}/${DIST_NAME}`);
}

async function main(): Promise<void> {
  if (!DRY && !TOKEN) {
    fail('GITHUB_TOKEN is missing. Put it in the .env file as GITHUB_TOKEN=... or export it');
  }
  auditComments();
  console.log('✔ no comments in source');

  step('bun', ['run', 'typecheck']);
  console.log('✔ types are valid');

  if (!DRY) ensureClean();

  if (SKIP_RELEASE) console.log('• release skipped');
  else step('bun', ['run', 'src/scripts/release.ts', ...(DRY ? ['--dry'] : [])]);

  if (!DRY && !SKIP_RELEASE && !existsSync(join(ROOT, 'CHANGELOG.md'))) fail('release failed');

  step('bun', ['run', 'build']);
  console.log('✔ sealed build ready');

  if (DRY) {
    console.log('\nDry run finished. Nothing was pushed.');
    return;
  }
  await publish();
  console.log('\nDone.');
}

await main();
