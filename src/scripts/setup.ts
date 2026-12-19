import { ensureKeys, FIELDS, loadStore } from './lib/config.ts';

const args = process.argv.slice(2);
const names = args.filter((arg) => FIELDS.some((field) => field.name === arg));
const all = args.includes('--all');

const store = await ensureKeys({ all, names });
const known = FIELDS.map((field) => field.name);
console.log('\nSaved on this computer in ~/.drakonsport/vars.json and .dev.vars');
for (const name of known) console.log(`${store.values[name] ? '✔' : '·'} ${name}`);
if (!loadStore().values.GITHUB_TOKEN) process.exitCode = 1;
