export type EntryType = 'feat' | 'fix' | 'perf' | 'refactor' | 'style';

export interface Entry {
  type: EntryType;
  scope: string;
  text: string;
  ar?: string;
  hash: string;
  breaking?: boolean;
}

export interface Release {
  version: string;
  date: string;
  entries: Entry[];
}

export const VISIBLE: EntryType[] = ['feat', 'fix', 'perf', 'refactor', 'style'];

const HEADINGS: Record<EntryType, string> = {
  feat: 'Added',
  fix: 'Fixed',
  perf: 'Performance',
  refactor: 'Changed',
  style: 'Style',
};

const PATTERN = /^(\w+)(?:\(([^)]+)\))?(!)?:\s+(.+)$/;

export interface Commit {
  hash: string;
  subject: string;
  body: string;
}

export function parseCommit(commit: Commit): (Entry & { raw: string }) | null {
  const match = PATTERN.exec(commit.subject.trim());
  if (!match) return null;
  const [, type, scope = 'app', bang, text] = match;
  const breaking = Boolean(bang) || /^BREAKING[ -]CHANGE:/m.test(commit.body);
  const arLine = /^ar:\s*(.+)$/m.exec(commit.body);
  return {
    type: type as EntryType,
    scope,
    text,
    ar: arLine ? arLine[1].trim() : undefined,
    hash: commit.hash.slice(0, 7),
    breaking,
    raw: type,
  };
}

export type Bump = 'major' | 'minor' | 'patch' | null;

export function decideBump(entries: (Entry & { raw: string })[]): Bump {
  if (entries.some((e) => e.breaking)) return 'major';
  if (entries.some((e) => e.type === 'feat')) return 'minor';
  if (entries.some((e) => VISIBLE.includes(e.type))) return 'patch';
  return null;
}

export function nextVersion(current: string, bump: Exclude<Bump, null>): string {
  const [major, minor, patch] = current.split('.').map(Number);
  if (bump === 'major') return `${major + 1}.0.0`;
  if (bump === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

export function renderMarkdown(releases: Release[]): string {
  const out = [
    '# Changelog',
    '',
  ];
  for (const release of releases) {
    out.push(`## ${release.version} (${release.date})`, '');
    for (const type of VISIBLE) {
      const items = release.entries.filter((e) => e.type === type);
      if (!items.length) continue;
      out.push(`### ${HEADINGS[type]}`, '');
      for (const item of items) {
        const flag = item.breaking ? ' **BREAKING**' : '';
        out.push(`- **${item.scope}:** ${item.text}${flag} (${item.hash})`);
      }
      out.push('');
    }
  }
  return `${out.join('\n').trimEnd()}\n`;
}
