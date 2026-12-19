import { checkBrevo, FIELDS, loadStore } from './lib/config.ts';

const PROJECT = process.env.CF_PROJECT || 'dspn';
const BASE = process.env.SITE || `https://${PROJECT}.pages.dev`;

interface Health {
  data: boolean;
  media: boolean;
  database: boolean;
  github: boolean;
  google: boolean;
  mail: 'unset' | 'untested' | 'ok' | 'failing';
  upstream: number | string | null;
}

const mark = (ok: boolean): string => (ok ? '✔' : '✖');

async function main(): Promise<void> {
  const store = loadStore();
  console.log(`Site: ${BASE}\n`);
  let health: Health | null = null;
  try {
    const response = await fetch(`${BASE}/api/v1/health`, { signal: AbortSignal.timeout(15000) });
    health = response.ok ? ((await response.json()) as Health) : null;
  } catch {
    health = null;
  }
  if (!health) {
    console.log('✖ the site did not answer. Run: bun run fix');
  } else {
    console.log(`${mark(health.database)} database${health.database ? '' : '   run: bun run fix'}`);
    console.log(`${mark(health.github)} GitHub sign in${health.github ? '' : '   run: bun run keys GITHUB_CLIENT_ID GITHUB_CLIENT_SECRET, then bun run fix'}`);
    console.log(`${mark(health.google)} Google sign in${health.google ? '' : '   run: bun run keys GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET, then bun run fix'}`);
    const mail = health.mail;
    console.log(
      `${mark(mail === 'ok')} email codes: ${mail}${mail === 'ok' ? '' : mail === 'failing' ? '   Brevo rejected the last send, run: bun run doctor again after fixing the key or the sender' : '   run: bun run keys BREVO_API_KEY MAIL_FROM, then bun run fix'}`,
    );
    console.log(`${mark(health.data)} scores data service${health.data ? '' : '   not set on Cloudflare, run: bun run keys DATA_ORIGIN MEDIA_ORIGIN, then bun run fix'}`);
    console.log(`${mark(health.media)} image service${health.media ? '' : '   not set on Cloudflare, run: bun run keys DATA_ORIGIN MEDIA_ORIGIN, then bun run fix'}`);
    if (health.data) console.log(`${mark(health.upstream === 200)} scores provider answer: ${health.upstream}`);
  }
  console.log('\nSaved on this computer');
  for (const field of FIELDS) console.log(`${store.values[field.name] ? '✔' : '·'} ${field.name}`);
  if (store.values.BREVO_API_KEY && store.values.MAIL_FROM) {
    const result = await checkBrevo(store.values.BREVO_API_KEY, store.values.MAIL_FROM);
    console.log('');
    for (const line of result.lines) console.log(`${mark(result.ok)} ${line}`);
  }
}

await main();
