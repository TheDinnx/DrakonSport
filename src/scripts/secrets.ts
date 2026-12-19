import { randomBytes } from 'node:crypto';
import { rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';

const ROOT = join(import.meta.dirname, '..', '..');
const args = process.argv.slice(2);
const PROJECT = args.find((a) => a.startsWith('--project='))?.slice(10) || 'dspn';
const ALL = args.includes('--all');

const FIELDS: { name: string; hint: string; auto?: boolean }[] = [
  { name: 'DATA_ORIGIN', hint: 'scores data service address' },
  { name: 'MEDIA_ORIGIN', hint: 'team and league image service address' },
  { name: 'SESSION_PEPPER', hint: 'generated for you', auto: true },
  { name: 'UPSTREAM_UA', hint: 'optional user agent' },
  { name: 'BREVO_API_KEY', hint: 'needed to send sign up emails' },
  { name: 'MAIL_FROM', hint: 'verified sender address in Brevo' },
  { name: 'MAIL_FROM_NAME', hint: 'sender name, default Drakon Sport' },
];

const wrangler = (params: string[]): { ok: boolean; out: string } => {
  const result = spawnSync('bunx', ['wrangler', ...params], { cwd: ROOT, encoding: 'utf8' });
  return { ok: result.status === 0, out: `${result.stdout || ''}${result.stderr || ''}` };
};

async function main(): Promise<void> {
  const listed = wrangler(['pages', 'secret', 'list', '--project-name', PROJECT]);
  if (!listed.ok) {
    console.error(`\n✖ could not read secrets of ${PROJECT}:\n${listed.out.trim().split('\n').slice(-6).join('\n')}`);
    process.exit(1);
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const values: Record<string, string> = {};
  for (const field of FIELDS) {
    const exists = listed.out.includes(field.name);
    if (exists && !ALL) {
      console.log(`✔ ${field.name} already set`);
      continue;
    }
    if (field.auto) {
      values[field.name] = randomBytes(32).toString('hex');
      console.log(`✔ ${field.name} generated`);
      continue;
    }
    const answer = (await rl.question(`${field.name} (${field.hint}, Enter to skip): `)).trim();
    if (answer) values[field.name] = answer;
  }
  rl.close();

  const names = Object.keys(values);
  if (!names.length) {
    console.log('\nNothing to upload.');
    return;
  }
  const file = join(tmpdir(), `drakon-secrets-${Date.now()}.json`);
  writeFileSync(file, JSON.stringify(values), { mode: 0o600 });
  try {
    const sent = wrangler(['pages', 'secret', 'bulk', file, '--project-name', PROJECT]);
    if (!sent.ok) {
      console.error(`\n✖ upload failed:\n${sent.out.trim().split('\n').slice(-6).join('\n')}`);
      process.exit(1);
    }
  } finally {
    rmSync(file, { force: true });
  }
  console.log(`\n✔ uploaded: ${names.join(', ')}`);
  console.log('Secrets apply to the next build. In Cloudflare open Deployments and press Retry deployment.');
}

await main();
