import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const DIR = join(homedir(), '.drakonsport');
const FILE = join(DIR, 'vars.json');
const DEV = join(ROOT, '.dev.vars');
const PROJECT = process.env.CF_PROJECT || 'dspn';
const SITE = `https://${PROJECT}.pages.dev`;

export interface Field {
  name: string;
  group: string;
  deploy: boolean;
  required?: boolean;
}

export interface Group {
  id: string;
  title: string;
  steps: string[];
}

export interface Store {
  values: Record<string, string>;
  skipped: string[];
}

export const GROUPS: Group[] = [
  {
    id: 'github-token',
    title: 'GitHub token, used to upload the project to GitHub',
    steps: [
      'Open https://github.com/settings/tokens/new',
      'Note: drakon. Expiration: No expiration.',
      'Tick the box named repo (the whole group).',
      'Press Generate token at the bottom and copy the token, it starts with ghp_',
    ],
  },
  {
    id: 'github-oauth',
    title: 'GitHub sign in for users and for the admin panel',
    steps: [
      'Open https://github.com/settings/developers, OAuth Apps, New OAuth App',
      `Application name: Drakon Sport. Homepage URL: ${SITE}`,
      `Authorization callback URL: ${SITE}/api/auth/github/callback`,
      'Press Register application and copy the Client ID.',
      'Press Generate a new client secret and copy it right away.',
    ],
  },
  {
    id: 'google-oauth',
    title: 'Google sign in for users',
    steps: [
      'Open https://console.cloud.google.com/ and create a project named Drakon Sport.',
      'Open APIs and Services, OAuth consent screen. Choose External, fill the app name and your email, save.',
      'In the same area press Publish app so every Google account can sign in.',
      'Open Credentials, Create credentials, OAuth client ID, Application type: Web application.',
      `Under Authorized redirect URIs add: ${SITE}/api/auth/google/callback`,
      'Press Create and copy the Client ID and the Client secret.',
    ],
  },
  {
    id: 'data',
    title: 'Scores data and image service addresses (you have the access for these)',
    steps: [
      'Paste the address you were given for the scores data service, starting with https://',
      'Then paste the address of the image service the same way.',
      'They are saved only on this computer and uploaded to Cloudflare as secrets. They never go to GitHub.',
      'If the site already worked before, they are still on Cloudflare. Press Enter to keep them.',
    ],
  },
  {
    id: 'brevo',
    title: 'Brevo, sends the verification code to the email',
    steps: [
      'Create a free account at https://www.brevo.com and finish the activation steps.',
      'Open Senders, Domains and Dedicated IPs, Senders, Add a sender with your real email.',
      'Open the email Brevo sends you and press the verify link.',
      'Open SMTP and API, API keys, Generate a new API key and copy it.',
      'If codes fail later with unrecognised IP address: Security, Authorised IPs, deactivate blocking.',
    ],
  },
];

export const FIELDS: Field[] = [
  { name: 'GITHUB_TOKEN', group: 'github-token', deploy: false, required: true },
  { name: 'GITHUB_CLIENT_ID', group: 'github-oauth', deploy: true },
  { name: 'GITHUB_CLIENT_SECRET', group: 'github-oauth', deploy: true },
  { name: 'GOOGLE_CLIENT_ID', group: 'google-oauth', deploy: true },
  { name: 'GOOGLE_CLIENT_SECRET', group: 'google-oauth', deploy: true },
  { name: 'DATA_ORIGIN', group: 'data', deploy: true },
  { name: 'MEDIA_ORIGIN', group: 'data', deploy: true },
  { name: 'BREVO_API_KEY', group: 'brevo', deploy: true },
  { name: 'MAIL_FROM', group: 'brevo', deploy: true },
];

const EXTRA = ['UPSTREAM_UA', 'MAIL_FROM_NAME'];

const parse = (file: string): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const index = line.indexOf('=');
    if (index > 0) out[line.slice(0, index).trim()] = line.slice(index + 1).trim();
  }
  return out;
};

export function loadStore(): Store {
  let stored: Partial<Store> = {};
  try {
    stored = JSON.parse(readFileSync(FILE, 'utf8')) as Partial<Store>;
  } catch {
    stored = {};
  }
  const values: Record<string, string> = { ...(stored.values || {}) };
  const names = [...FIELDS.map((field) => field.name), ...EXTRA];
  for (const source of [parse(DEV), parse(join(ROOT, '.env')), process.env]) {
    for (const name of names) {
      const value = (source as Record<string, string | undefined>)[name];
      if (!values[name] && value) values[name] = value;
    }
  }
  return { values, skipped: (stored.skipped || []).filter((name) => !values[name]) };
}

export function saveStore(store: Store): void {
  mkdirSync(DIR, { recursive: true, mode: 0o700 });
  writeFileSync(FILE, JSON.stringify(store, null, 2), { mode: 0o600 });
  chmodSync(FILE, 0o600);
  const dev = parse(DEV);
  const names = [...FIELDS.filter((field) => field.deploy).map((field) => field.name), ...EXTRA];
  for (const name of names) if (store.values[name]) dev[name] = store.values[name];
  writeFileSync(
    DEV,
    `${Object.entries(dev)
      .map(([key, value]) => `${key}=${value}`)
      .join('\n')}\n`,
  );
}

async function ask(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

export async function checkGithub(token: string): Promise<{ ok: boolean; text: string }> {
  try {
    const response = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'drakon-setup',
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return { ok: false, text: `GitHub answered ${response.status}, the token is wrong or expired` };
    const body = (await response.json()) as { login?: string };
    return { ok: true, text: `GitHub token works for ${body.login}` };
  } catch {
    return { ok: false, text: 'could not reach GitHub' };
  }
}

export async function checkBrevo(key: string, from: string): Promise<{ ok: boolean; lines: string[] }> {
  const lines: string[] = [];
  const call = async (path: string) =>
    fetch(`https://api.brevo.com/v3/${path}`, {
      headers: { 'api-key': key, Accept: 'application/json' },
      signal: AbortSignal.timeout(12000),
    });
  try {
    const account = await call('account');
    if (!account.ok) {
      const body = (await account.json().catch(() => ({}))) as { message?: string };
      lines.push(`Brevo rejected the API key (${account.status}): ${body.message || 'no details'}`);
      return { ok: false, lines };
    }
    const senders = await call('senders');
    const body = (await senders.json().catch(() => ({}))) as {
      senders?: { email: string; active: boolean }[];
    };
    const found = (body.senders || []).find(
      (sender) => sender.email.toLowerCase() === from.toLowerCase(),
    );
    if (!found) {
      lines.push(`${from} is not a sender in Brevo. Add it under Senders and verify it.`);
      return { ok: false, lines };
    }
    if (!found.active) {
      lines.push(`${from} is not verified yet. Open the email from Brevo and press the verify link.`);
      return { ok: false, lines };
    }
    lines.push(`Brevo key works and ${from} is a verified sender`);
    return { ok: true, lines };
  } catch {
    lines.push('could not reach Brevo');
    return { ok: false, lines };
  }
}

async function validate(name: string, store: Store): Promise<boolean> {
  if (name === 'DATA_ORIGIN' || name === 'MEDIA_ORIGIN') {
    const cleaned = store.values[name].replace(/\/+$/, '');
    if (!/^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(cleaned)) {
      console.log('✖ it must start with https:// and have no spaces');
      return false;
    }
    store.values[name] = cleaned;
    console.log(`✔ ${name} saved`);
    return true;
  }
  if (name === 'GITHUB_TOKEN') {
    const result = await checkGithub(store.values[name]);
    console.log(`${result.ok ? '✔' : '✖'} ${result.text}`);
    return result.ok;
  }
  if (name === 'MAIL_FROM' && store.values.BREVO_API_KEY) {
    const result = await checkBrevo(store.values.BREVO_API_KEY, store.values.MAIL_FROM);
    for (const line of result.lines) console.log(`${result.ok ? '✔' : '✖'} ${line}`);
    return true;
  }
  return true;
}

export async function ensureKeys(
  options: { all?: boolean; names?: string[] } = {},
): Promise<Store> {
  const store = loadStore();
  if (!process.stdin.isTTY) return store;
  const declined = new Set<string>();
  let shown = '';
  for (const field of FIELDS) {
    const forced = options.names?.includes(field.name) || false;
    if (options.names?.length && !forced) continue;
    if (!forced && store.values[field.name]) continue;
    if (!forced && !options.all && store.skipped.includes(field.name)) continue;
    if (declined.has(field.group)) {
      if (!store.skipped.includes(field.name)) store.skipped.push(field.name);
      continue;
    }
    if (shown !== field.group) {
      const group = GROUPS.find((item) => item.id === field.group) as Group;
      console.log(`\n${group.title}`);
      group.steps.forEach((step, index) => console.log(`  ${index + 1}. ${step}`));
      console.log('');
      shown = field.group;
    }
    let answer = '';
    let rejected = false;
    do {
      rejected = false;
      answer = await ask(`${field.name}${field.required ? '' : ' (press Enter to skip)'}: `);
      if (answer) {
        store.values[field.name] = answer;
        if (!(await validate(field.name, store))) {
          delete store.values[field.name];
          answer = '';
          rejected = true;
        }
      } else if (field.required) {
        console.log('This one is needed to upload to GitHub.');
      }
    } while (!answer && (field.required || rejected));
    if (answer) {
      store.skipped = store.skipped.filter((name) => name !== field.name);
    } else {
      declined.add(field.group);
      if (!store.skipped.includes(field.name)) store.skipped.push(field.name);
    }
    saveStore(store);
  }
  saveStore(store);
  return store;
}

export const missing = (store: Store): string[] =>
  FIELDS.filter((field) => !store.values[field.name]).map((field) => field.name);
