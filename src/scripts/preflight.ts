import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

if (!process.env.CF_PAGES) {
  const file = join(homedir(), '.drakonsport', 'vars.json');
  let values: Record<string, string> = {};
  if (existsSync(file)) {
    try {
      values = (JSON.parse(readFileSync(file, 'utf8')) as { values?: Record<string, string> }).values || {};
    } catch {
      values = {};
    }
  }
  const wanted: [string, string][] = [
    ['GITHUB_TOKEN', 'uploading to GitHub'],
    ['GITHUB_CLIENT_ID', 'GitHub sign in'],
    ['GOOGLE_CLIENT_ID', 'Google sign in'],
    ['DATA_ORIGIN', 'scores data'],
    ['BREVO_API_KEY', 'email codes'],
  ];
  const absent = wanted.filter(([name]) => !values[name] && !process.env[name]);
  if (absent.length) {
    console.log('\nNot set yet, run bun run keys to add them:');
    for (const [name, use] of absent) console.log(`  ${name}  (${use})`);
    console.log('');
  }
}
