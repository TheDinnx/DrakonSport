import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  decideBump,
  nextVersion,
  parseCommit,
  renderMarkdown,
  VISIBLE,
  type Bump,
  type Commit,
  type Release,
} from './lib/changelog.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PACKAGE = join(ROOT, 'package.json');
const DATA = join(ROOT, 'src/data/changelog.json');
const MARKDOWN = join(ROOT, 'CHANGELOG.md');

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const forced = args.find((arg) => /^--(major|minor|patch)$/.test(arg))?.slice(2) as Bump;

const git = (...parts: string[]): string =>
  execFileSync('git', parts, { cwd: ROOT, encoding: 'utf8' }).trim();

const lastTag = (): string => {
  try {
    return git('describe', '--tags', '--abbrev=0', '--match', 'v*');
  } catch {
    return '';
  }
};

const readCommits = (since: string): Commit[] => {
  const range = since ? `${since}..HEAD` : 'HEAD';
  const raw = execFileSync(
    'git',
    ['log', range, '--no-merges', '--pretty=format:%H%x1f%s%x1f%b%x1e'],
    { cwd: ROOT, encoding: 'utf8' },
  );
  return raw
    .split('\x1e')
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const [hash, subject, body = ''] = chunk.split('\x1f');
      return { hash, subject, body };
    });
};

const main = (): void => {
  if (!dry && git('status', '--porcelain')) {
    console.error('✖ working tree has uncommitted changes; commit them first');
    process.exit(1);
  }
  const since = lastTag();
  const parsed = readCommits(since)
    .map(parseCommit)
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
    .filter((entry) => entry.raw !== 'chore' || entry.breaking);
  const bump = forced || decideBump(parsed);
  if (!bump) {
    console.log('✔ nothing to release since', since || 'the first commit');
    return;
  }
  const pkg = JSON.parse(readFileSync(PACKAGE, 'utf8')) as { version: string };
  const version = nextVersion(pkg.version, bump);
  const release: Release = {
    version,
    date: new Date().toISOString().slice(0, 10),
    entries: parsed
      .filter((entry) => VISIBLE.includes(entry.type) || entry.breaking)
      .map(({ raw: _raw, ...entry }) => entry),
  };
  console.log(`✔ ${pkg.version} → ${version} (${bump}), ${release.entries.length} entries`);
  if (dry) return;

  const history = JSON.parse(readFileSync(DATA, 'utf8')) as Release[];
  const releases = [release, ...history.filter((item) => item.version !== version)];
  writeFileSync(DATA, `${JSON.stringify(releases, null, 2)}\n`);
  writeFileSync(MARKDOWN, renderMarkdown(releases));
  writeFileSync(PACKAGE, readFileSync(PACKAGE, 'utf8').replace(pkg.version, version));
  git('add', 'package.json', 'CHANGELOG.md', 'src/data/changelog.json');
  git('commit', '-m', `chore(release): v${version}`);
  git('tag', '-a', `v${version}`, '-m', `v${version}`);
  console.log(`✔ committed and tagged v${version}`);
};

main();
