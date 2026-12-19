import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { gitWithToken } from './lib/git.ts';
import { removeStale } from './lib/stale.ts';

const OWNER = process.env.GH_OWNER || 'TheDinnx';
const NAME = process.env.GH_REPO || 'DrakonSport';
const TOKEN = process.env.GITHUB_TOKEN || '';
const ROOT = join(import.meta.dirname, '..');
const REMOTE = `https://github.com/${OWNER}/${NAME}.git`;
const args = new Set(process.argv.slice(2));

const MESSAGES: Record<string, string> = {
  '.gitignore': 'chore(repo): ignore build output, secrets and private tools',
  '.prettierrc': 'chore(format): add prettier settings',
  '.nvmrc': 'chore(node): pin Node 22.19 for Wrangler',
  'package.json': 'chore(deps): add the project manifest with dev, build and deploy scripts',
  'bun.lock': 'chore(deps): lock dependency versions',
  'tsconfig.json': 'chore(ts): enable strict TypeScript for app and functions',
  'vite.config.ts': 'build(vite): add the sealed production build',
  'wrangler.toml': 'chore(cloudflare): add Pages and D1 configuration',
  'scripts/init-local.ts': 'feat(dev): add one command local setup',
  'scripts/bind-database.ts': 'build(cloudflare): bind the D1 database id during Pages builds',
  'schema.sql': 'feat(db): add D1 tables for accounts, sessions, channels and vault',
  'functions/core/env.ts': 'feat(api): add environment bindings and provider query defaults',
  'functions/core/http.ts': 'feat(api): add JSON replies and request guards',
  'functions/core/security.ts': 'feat(security): add password hashing, codes and rate limits',
  'functions/core/user-session.ts': 'feat(auth): add hashed user sessions in secure cookies',
  'functions/core/admin-session.ts': 'feat(admin): add GitHub backed admin sessions',
  'functions/core/mail.ts': 'feat(auth): add verification and reset emails',
  'functions/core/provider.ts': 'feat(api): add the server side data and image provider client',
  'functions/core/normalize.ts': 'feat(api): shape fixtures, matches, tables and news for the app',
  'functions/core/vault.ts': 'feat(vault): add AES-256-GCM encrypted key storage',
  'functions/core/playlist.ts': 'feat(admin): add M3U and M3U8 playlist parser',
  'functions/api/[[path]].ts': 'feat(api): serve feed, match center, tables, news and media',
  'functions/api/auth/[[path]].ts': 'feat(auth): add sign up, verify, login, reset and logout',
  'functions/api/auth/github/index.ts': 'feat(admin): start the GitHub sign in',
  'functions/api/auth/github/callback.ts': 'feat(admin): finish the GitHub sign in for the owner only',
  'functions/api/admin/[[path]].ts': 'feat(admin): manage channels and import M3U playlists',
  'functions/api/v1/channels.ts': 'feat(watch): list channels for signed in viewers',
  'functions/api/v1/play.ts': 'feat(watch): hand out stream addresses behind a rate limit',
  'functions/admin/[[path]].ts': 'feat(vault): add the private developer endpoint',
  'functions/admin/vault-page.ts': 'feat(vault): add the private developer page',
  'public/_headers': 'feat(security): add strict response headers and asset caching',
  'public/robots.txt': 'chore(seo): add robots rules',
  'public/manifest.webmanifest': 'feat(pwa): add the install manifest',
  'public/icon.svg': 'feat(icon): add the blue Drakon Sport app icon',
  'public/favicon.svg': 'feat(icon): add the plain blue tab icon',
  'public/favicon-winter.svg': 'feat(icon): show snow on the tab icon in winter only',
  'public/icon-192.png': 'feat(icon): add the 192px install icon',
  'public/icon-512.png': 'feat(icon): add the 512px install icon',
  'public/icon-maskable-512.png': 'feat(icon): add the maskable install icon',
  'public/apple-touch-icon.png': 'feat(icon): add the iOS home screen icon',
  'index.html': 'feat(app): add the HTML entry page',
  'src/env.d.ts': 'chore(ts): declare build time globals',
  'src/types.ts': 'feat(app): add shared data types',
  'src/main.tsx': 'feat(app): mount the app with language, auth and theme providers',
  'src/app/App.tsx': 'feat(app): add the shell with header and navigation',
  'src/lib/router.ts': 'feat(app): add hash routing',
  'src/lib/resource.ts': 'feat(app): add the cached polling data hook',
  'src/lib/auth.tsx': 'feat(auth): add the auth context for users and admin',
  'src/lib/storage.ts': 'feat(settings): persist settings locally',
  'src/lib/format.ts': 'feat(app): add date, time and score formatting',
  'src/lib/color.ts': 'feat(theme): add accent color helpers',
  'src/lib/themes.ts': 'feat(theme): add switchable themes and custom accent',
  'src/lib/version.ts': 'feat(app): expose the app version',
  'src/lib/season-art.ts': 'feat(icon): add the winter snow artwork',
  'src/lib/season.ts': 'feat(icon): show snow only from December to February',
  'src/i18n/en.ts': 'feat(i18n): add English dictionary',
  'src/i18n/ar.ts': 'feat(i18n): add Arabic dictionary',
  'src/i18n/index.tsx': 'feat(i18n): add language provider with RTL support',
  'src/data/changelog.json': 'chore(changelog): add release data for the what is new page',
  'src/components/Icon.tsx': 'feat(ui): add icons and the blue Drakon Sport mark',
  'src/components/Crest.tsx': 'feat(ui): add team and league crests',
  'src/components/StatusView.tsx': 'feat(ui): add loading, empty and error views',
  'src/components/MatchRow.tsx': 'feat(scores): add the match row',
  'src/components/MatchCenter.tsx': 'feat(scores): add the match center',
  'src/components/VideoPlayer.tsx': 'feat(watch): add the HLS player with automatic recovery',
  'src/pages/ScoresPage.tsx': 'feat(scores): add live scores and fixtures by day',
  'src/pages/TablesPage.tsx': 'feat(tables): add league tables',
  'src/pages/NewsPage.tsx': 'feat(news): add the news feed',
  'src/pages/WatchPage.tsx': 'feat(watch): add the channels page',
  'src/pages/SettingsPage.tsx': 'feat(settings): add language, theme and accent settings',
  'src/pages/AccountPage.tsx': 'feat(auth): add sign in, sign up and password reset',
  'src/pages/AdminPage.tsx': 'feat(admin): add the channel manager with playlist import',
  'src/pages/ChangelogPage.tsx': 'feat(changelog): add the what is new page',
  'src/styles/tokens.css': 'style(tokens): add colors, spacing and radius tokens',
  'src/styles/reset.css': 'style(reset): add the base reset',
  'src/styles/themes.css': 'style(theme): add theme palettes',
  'src/styles/layout.css': 'style(layout): add header, navigation and page layout',
  'src/styles/content.css': 'style(content): add shared page and notice styles',
  'src/styles/scores.css': 'style(scores): style the scores page',
  'src/styles/match.css': 'style(scores): style the match center',
  'src/styles/tables.css': 'style(tables): style league tables',
  'src/styles/player.css': 'style(watch): style the player and channel list',
  'src/styles/account.css': 'style(auth): style account and admin forms',
  'src/styles/changelog.css': 'style(changelog): style the what is new page',
  'src/styles/responsive.css': 'style(responsive): adapt layouts to small screens',
  'src/styles/index.css': 'style(app): bundle all stylesheets',
  'README.md': 'docs(readme): document setup, secrets and deployment',
  'CHANGELOG.md': 'docs(changelog): add the release history',
};

const git = (params: string[], cwd = ROOT): string =>
  execFileSync('git', params, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

const authed = (params: string[]): string => gitWithToken(TOKEN, params, ROOT);

const fail = (message: string): never => {
  console.error(`\n✖ ${message}`);
  process.exit(1);
};

const fallback = (file: string): string => {
  const parts = file.split('/');
  const scope = parts.length > 1 ? parts[parts.length - 2].replace(/^_/, '') : 'repo';
  return `chore(${scope}): add ${parts[parts.length - 1]}`;
};

async function confirm(): Promise<void> {
  if (args.has('--yes')) return;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(
    'This deletes ALL old commits, tags and releases and replaces them with one commit per file.\nType YES to continue: ',
  );
  rl.close();
  if (answer.trim() !== 'YES') fail('cancelled, nothing was changed');
}

async function purgeReleases(): Promise<void> {
  const base = `https://api.github.com/repos/${OWNER}/${NAME}/releases`;
  const headers = {
    Authorization: `Bearer ${TOKEN}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const response = await fetch(`${base}?per_page=100`, { headers });
  if (!response.ok) return;
  const releases = (await response.json()) as { id: number }[];
  for (const release of releases) await fetch(`${base}/${release.id}`, { method: 'DELETE', headers });
  if (releases.length) console.log(`✔ ${releases.length} old GitHub releases removed`);
}

function rewrite(version: string, original: string): void {
  const removed = removeStale(ROOT);
  if (removed.length) console.log(`✔ stale files removed: ${removed.join(', ')}`);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = join(ROOT, '..', `${NAME}-backup-${stamp}.bundle`);
  try {
    git(['bundle', 'create', backup, '--all']);
    console.log(`✔ backup saved to ${backup}`);
  } catch {
    console.log('• no history to back up');
  }

  const name = (() => {
    try {
      return git(['config', 'user.name']).trim() || OWNER;
    } catch {
      return OWNER;
    }
  })();
  const email = (() => {
    try {
      return git(['config', 'user.email']).trim() || `${OWNER}@users.noreply.github.com`;
    } catch {
      return `${OWNER}@users.noreply.github.com`;
    }
  })();
  const identity = ['-c', `user.name=${name}`, '-c', `user.email=${email}`];

  try {
    git(['checkout', '--orphan', 'fresh-main']);
    git(['rm', '-r', '-q', '-f', '--cached', '.']);
    const present = new Set(
      git(['ls-files', '--others', '--exclude-standard']).split('\n').filter(Boolean),
    );
    const ordered = [
      ...Object.keys(MESSAGES).filter((file) => present.has(file)),
      ...[...present].filter((file) => !(file in MESSAGES)).sort(),
    ];
    for (const file of ordered) {
      if (!existsSync(join(ROOT, file))) continue;
      git(['add', '--', file]);
      git([...identity, 'commit', '-q', '-m', MESSAGES[file] || fallback(file)]);
      console.log(`✔ ${MESSAGES[file] || fallback(file)}`);
    }

    for (const branch of git(['branch', '--format=%(refname:short)']).split('\n').filter(Boolean)) {
      if (branch !== 'fresh-main') git(['branch', '-D', branch]);
    }
    for (const tag of git(['tag', '-l']).split('\n').filter(Boolean)) git(['tag', '-d', tag]);
    git(['branch', '-m', 'main']);
    git([...identity, 'tag', '-a', `v${version}`, '-m', `v${version}`]);
    git(['reflog', 'expire', '--expire=now', '--all']);
    git(['gc', '--prune=now', '-q']);
    console.log(`✔ fresh history built, tagged v${version}`);
  } catch (error) {
    console.error(`\nFailed, restoring. Your files are untouched and a backup exists at ${backup}`);
    try {
      git(['checkout', '-f', original]);
    } catch {
      console.error(`Run: git checkout -f ${original}`);
    }
    throw error;
  }
}

async function verifyAccess(): Promise<void> {
  const response = await fetch(`https://api.github.com/repos/${OWNER}/${NAME}`, {
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (response.status === 401) fail('GITHUB_TOKEN is invalid or expired. Create a new one and put it in .env');
  if (response.status === 404) {
    fail(`this token cannot see ${OWNER}/${NAME}. Use a classic token with the repo scope`);
  }
  const body = (await response.json()) as { permissions?: { push?: boolean } };
  if (!body.permissions?.push) {
    fail(
      `this token can read ${OWNER}/${NAME} but cannot write to it. Use a classic token with the repo scope, or a fine-grained one with Contents set to read and write`,
    );
  }
  console.log('✔ token can write to the repository');
}

async function main(): Promise<void> {
  if (git(['rev-parse', '--is-inside-work-tree']).trim() !== 'true') fail('not a git repository');
  const version = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string })
    .version;
  const original = git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
  const pushOnly = args.has('--push-only');
  const localOnly = args.has('--no-push');

  if (!localOnly) {
    if (!TOKEN) fail('GITHUB_TOKEN is missing in .env');
    await verifyAccess();
  }
  if (!pushOnly) {
    await confirm();
    rewrite(version, original);
  }

  if (args.has('--no-push')) {
    console.log('\nDone locally. Push skipped.');
    return;
  }
  try {
    git(['remote', 'get-url', 'origin']);
  } catch {
    git(['remote', 'add', 'origin', REMOTE]);
  }
  authed([
    'push',
    '--force',
    '--prune',
    REMOTE,
    'refs/heads/main:refs/heads/main',
    'refs/tags/*:refs/tags/*',
  ]);
  console.log(`✔ ${OWNER}/${NAME} now holds only the fresh history`);
  await purgeReleases();
  try {
    authed(['fetch', REMOTE, '+main:refs/remotes/origin/main']);
    git(['branch', '--set-upstream-to=origin/main', 'main']);
  } catch {
    console.log('• could not link origin/main');
  }
  console.log('\nDone.');
}

await main();
