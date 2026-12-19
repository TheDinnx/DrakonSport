import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..');
const target = join(ROOT, '.dev.vars');
const template = ['DATA_ORIGIN=', 'MEDIA_ORIGIN=', 'UPSTREAM_UA=', 'SESSION_PEPPER=', 'DEV_ECHO_CODE=1'].join('\n');

const current = existsSync(target) ? readFileSync(target, 'utf8') : '';
const values = new Map<string, string>();
for (const line of current.split('\n')) {
  const index = line.indexOf('=');
  if (index > 0) values.set(line.slice(0, index).trim(), line.slice(index + 1).trim());
}

const lines = template
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const key = line.slice(0, line.indexOf('='));
    const fallback = line.slice(key.length + 1);
    const value = values.get(key) || fallback;
    if (key === 'SESSION_PEPPER' && !value) return `${key}=${randomBytes(32).toString('hex')}`;
    return `${key}=${value}`;
  });

for (const [key, value] of values) {
  if (!lines.some((line) => line.startsWith(`${key}=`))) lines.push(`${key}=${value}`);
}

writeFileSync(target, `${lines.join('\n')}\n`);

const missing = lines
  .filter((line) => /^(DATA_ORIGIN|MEDIA_ORIGIN)=$/.test(line))
  .map((line) => line.slice(0, -1));
if (missing.length) {
  console.log(`\n.dev.vars is ready. Fill in: ${missing.join(', ')}`);
} else {
  console.log('\n.dev.vars is ready.');
}
