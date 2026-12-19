import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ZERO_ID = '00000000-0000-0000-0000-000000000000';
const file = join(import.meta.dirname, '..', '..', 'wrangler.toml');
const source = readFileSync(file, 'utf8');

if (process.env.CF_PAGES && source.includes(ZERO_ID)) {
  const id = (process.env.D1_DATABASE_ID || '').trim();
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    writeFileSync(file, source.replace(ZERO_ID, id));
    console.log('database id bound');
  } else {
    writeFileSync(file, source.replace(/\n\[\[d1_databases\]\][\s\S]*$/, '\n'));
    console.log('no database id, building without the database binding');
  }
}
