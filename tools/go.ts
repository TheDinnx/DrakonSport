import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { removeStale } from './lib/stale.ts';

const ROOT = join(import.meta.dirname, '..');
const TOML = join(ROOT, 'wrangler.toml');
const PROJECT = process.env.CF_PROJECT || 'drakonsport';
const DATABASE = process.env.CF_DATABASE || 'DrakonSport';
const ZERO_ID = '00000000-0000-0000-0000-000000000000';
const MIN_NODE = [22, 19, 0];

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith('--')));
const message = args.find((arg) => !arg.startsWith('--')) || 'chore(sync): update project';

const fail = (text: string): never => {
  console.error(`\n✖ ${text}`);
  process.exit(1);
};

const title = (text: string): void => console.log(`\n▸ ${text}`);

const run = (command: string, params: string[], quiet = false): string => {
  const result = spawnSync(command, params, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: quiet ? ['ignore', 'pipe', 'pipe'] : ['inherit', 'inherit', 'inherit'],
  });
  if (result.status !== 0) {
    if (quiet) process.stderr.write(result.stderr || '');
    throw new Error(`${command} ${params.join(' ')} failed`);
  }
  return result.stdout || '';
};

const atLeast = (version: number[]): boolean => {
  for (let index = 0; index < MIN_NODE.length; index += 1) {
    if ((version[index] || 0) > MIN_NODE[index]) return true;
    if ((version[index] || 0) < MIN_NODE[index]) return false;
  }
  return true;
};

const parseVersion = (value: string): number[] =>
  value.replace(/^v/, '').split('.').map((part) => Number.parseInt(part, 10) || 0);

function ensureNode(): void {
  const current = parseVersion(execFileSync('node', ['-v'], { encoding: 'utf8' }).trim());
  if (atLeast(current)) return;
  const base = join(process.env.NVM_DIR || join(homedir(), '.nvm'), 'versions', 'node');
  const found = existsSync(base)
    ? readdirSync(base)
        .filter((name) => atLeast(parseVersion(name)))
        .sort((a, b) => {
          const left = parseVersion(a);
          const right = parseVersion(b);
          for (let index = 0; index < 3; index += 1) {
            if (left[index] !== right[index]) return right[index] - left[index];
          }
          return 0;
        })[0]
    : '';
  if (!found) fail('Node 22.19 or newer is required. Run: nvm install 22.19.0');
  process.env.PATH = `${join(base, found, 'bin')}:${process.env.PATH}`;
  console.log(`✔ using Node ${found}`);
}

function commitAll(): void {
  if (!run('git', ['status', '--porcelain'], true).trim()) {
    console.log('✔ nothing new to commit');
    return;
  }
  run('git', ['add', '-A']);
  run('git', ['commit', '-m', message]);
  console.log('✔ changes committed');
}

const wrangler = (params: string[], quiet = false): string => run('bunx', ['wrangler', ...params], quiet);

function ensureCloudflareLogin(): void {
  if (process.env.CLOUDFLARE_API_TOKEN) return;
  const who = run('bunx', ['wrangler', 'whoami'], true);
  if (/not authenticated/i.test(who)) {
    console.log('Opening the browser to sign in to Cloudflare');
    wrangler(['login']);
  }
}

function findDatabaseId(): string {
  const raw = wrangler(['d1', 'list', '--json'], true);
  const listed = JSON.parse(raw.slice(raw.indexOf('['), raw.lastIndexOf(']') + 1) || '[]') as {
    name: string;
    uuid: string;
  }[];
  return listed.find((item) => item.name === DATABASE)?.uuid || '';
}

const SECRETS = ['DATA_ORIGIN', 'MEDIA_ORIGIN', 'SESSION_PEPPER', 'UPSTREAM_UA'];

const localVars = (): Record<string, string> => {
  const file = join(ROOT, '.dev.vars');
  const out: Record<string, string> = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const index = line.indexOf('=');
    if (index > 0) out[line.slice(0, index).trim()] = line.slice(index + 1).trim();
  }
  return out;
};

async function syncSecrets(): Promise<void> {
  const remote = wrangler(['pages', 'secret', 'list', '--project-name', PROJECT], true);
  const local = localVars();
  const values: Record<string, string> = {};
  const rl = process.stdin.isTTY
    ? createInterface({ input: process.stdin, output: process.stdout })
    : null;
  for (const name of SECRETS) {
    if (remote.includes(name)) continue;
    let value = local[name] || '';
    if (!value && rl) value = (await rl.question(`${name} (Enter to skip): `)).trim();
    if (value) values[name] = value;
  }
  rl?.close();
  const names = Object.keys(values);
  if (!names.length) {
    console.log('✔ secrets already set');
    return;
  }
  const file = join(tmpdir(), `drakon-secrets-${Date.now()}.json`);
  writeFileSync(file, JSON.stringify(values), { mode: 0o600 });
  try {
    wrangler(['pages', 'secret', 'bulk', file, '--project-name', PROJECT]);
  } finally {
    rmSync(file, { force: true });
  }
  console.log(`✔ secrets uploaded: ${names.join(', ')}`);
}

async function deployCloudflare(direct: boolean): Promise<void> {
  ensureCloudflareLogin();
  const original = readFileSync(TOML, 'utf8');
  let databaseId = /database_id\s*=\s*"([^"]+)"/.exec(original)?.[1] || '';
  try {
    if (original.includes(ZERO_ID)) {
      let id = findDatabaseId();
      if (!id) {
        wrangler(['d1', 'create', DATABASE]);
        id = findDatabaseId();
      }
      if (!id) fail(`could not find or create the ${DATABASE} database`);
      databaseId = id;
      writeFileSync(TOML, original.replace(ZERO_ID, id));
      console.log('✔ database id resolved');
    }
    wrangler(['d1', 'execute', DATABASE, '--remote', '--file', 'schema.sql']);
    console.log('✔ database schema applied');
    if (!direct) {
      console.log(`
Cloudflare will build from GitHub. In the Pages project, Settings, Builds, Variables and secrets, add:
  D1_DATABASE_ID = ${databaseId}
Then under Settings, Variables and secrets (Production), add as Secret: DATA_ORIGIN, MEDIA_ORIGIN, SESSION_PEPPER, UPSTREAM_UA`);
      return;
    }
    const created = spawnSync(
      'bunx',
      ['wrangler', 'pages', 'project', 'create', PROJECT, '--production-branch', 'main'],
      { cwd: ROOT, encoding: 'utf8' },
    );
    const output = `${created.stdout || ''}${created.stderr || ''}`;
    if (created.status === 0) console.log('✔ pages project created');
    else if (/already exists|A project with this name/i.test(output)) console.log('✔ pages project already exists');
    else fail(`could not create the Pages project:\n${output.trim().split('\n').slice(-8).join('\n')}`);
    await syncSecrets();
    wrangler(['pages', 'deploy', 'dist', '--project-name', PROJECT, '--branch', 'main']);
    console.log('✔ deployed to Cloudflare Pages');
  } finally {
    writeFileSync(TOML, original);
  }
}

async function main(): Promise<void> {
  title('environment');
  ensureNode();
  const removed = removeStale(ROOT);
  if (removed.length) console.log(`✔ stale files removed: ${removed.join(', ')}`);
  run('bun', ['run', 'scripts/init-local.ts']);

  if (!flags.has('--skip-check')) {
    title('data connections');
    try {
      run('bun', ['run', 'tools/check.ts']);
    } catch {
      console.log('! some connections failed, continuing');
    }
  }

  if (flags.has('--clean')) {
    title('fresh history');
    try {
      run('bun', ['run', 'tools/fresh.ts', '--yes']);
    } catch {
      fail('history rewrite failed, see the message above');
    }
  }

  title('commit');
  commitAll();

  title('github and build');
  try {
    run('bun', ['run', 'tools/ship.ts', ...(flags.has('--public') ? ['--public'] : [])]);
  } catch {
    fail('ship failed, see the message above');
  }

  if (flags.has('--skip-deploy')) {
    console.log('\nDone. Deploy skipped.');
    return;
  }

  title('cloudflare');
  try {
    await deployCloudflare(flags.has('--direct'));
  } catch (error) {
    fail(error instanceof Error ? error.message : 'deploy failed');
  }
  console.log(flags.has('--direct') ? '\nDone. Everything is live.' : '\nDone. Cloudflare is building from GitHub now.');
}

await main();
