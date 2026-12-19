import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadStore } from './lib/config.ts';
import { baseQuery, type Env, type Lang } from '../../functions/core/env.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const TIMEOUT = 15000;
const FEATURED = '7,17,25,572,573';

const readVars = (): Record<string, string> => {
  const file = join(ROOT, '.dev.vars');
  const out: Record<string, string> = {};
  if (!existsSync(file)) return out;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const index = line.indexOf('=');
    if (index > 0) out[line.slice(0, index).trim()] = line.slice(index + 1).trim();
  }
  return out;
};

const vars = { ...readVars(), ...loadStore().values, ...process.env } as Record<string, string | undefined>;
const clean = (value: string | undefined): string => (value || '').replace(/\/+$/, '');
const DATA = clean(vars.DATA_ORIGIN);
const MEDIA = clean(vars.MEDIA_ORIGIN);
const env = {
  SOURCE_TZ_ID: vars.SOURCE_TZ_ID,
  SOURCE_COUNTRY_ID: vars.SOURCE_COUNTRY_ID,
} as Env;

const pad = (n: number): string => String(n).padStart(2, '0');
const today = (): string => {
  const now = new Date();
  return `${pad(now.getUTCDate())}-${pad(now.getUTCMonth() + 1)}-${now.getUTCFullYear()}`;
};

const headers = (): Record<string, string> => {
  const out: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': 'en',
    Referer: `${DATA}/`,
  };
  if (vars.UPSTREAM_UA) out['User-Agent'] = vars.UPSTREAM_UA;
  return out;
};

interface Probe {
  label: string;
  run: () => Promise<string>;
}

const data = async (path: string, lang: Lang, extra: Record<string, string>): Promise<unknown> => {
  const query = baseQuery(env, lang);
  for (const [key, value] of Object.entries(extra)) query.set(key, value);
  const response = await fetch(`${DATA}/${path}?${query.toString()}`, {
    headers: headers(),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

const count = (value: unknown): number => (Array.isArray(value) ? value.length : 0);

const probes: Probe[] = [
  {
    label: 'fixtures (en)',
    run: async () => {
      const day = today();
      const body = (await data('Data/Games/', 'en', {
        FromDate: day,
        ToDate: day,
        sports: '1',
        FullCurrTime: 'true',
        withExpanded: 'true',
        light: 'false',
        FavoriteCompetitions: FEATURED,
      })) as { Games?: unknown };
      if (!Array.isArray(body.Games)) throw new Error('response has no Games list');
      return `${count(body.Games)} games today`;
    },
  },
  {
    label: 'fixtures (ar)',
    run: async () => {
      const day = today();
      const body = (await data('Data/Games/', 'ar', {
        FromDate: day,
        ToDate: day,
        sports: '1',
        FullCurrTime: 'true',
        withExpanded: 'true',
        light: 'false',
        FavoriteCompetitions: FEATURED,
      })) as { Games?: unknown };
      if (!Array.isArray(body.Games)) throw new Error('response has no Games list');
      return `${count(body.Games)} games today`;
    },
  },
  {
    label: 'league table',
    run: async () => {
      const body = (await data('Data/Competitions/Tables/', 'en', { competitions: '7' })) as Record<
        string,
        unknown
      >;
      return `keys: ${Object.keys(body).slice(0, 5).join(', ') || 'none'}`;
    },
  },
  {
    label: 'news',
    run: async () => {
      const body = (await data('Data/Dashboard/Light/', 'en', {
        Competitions: FEATURED,
        OnlyInLang: 'true',
        OnlyInCountry: 'false',
        WithTransfers: 'true',
        FilterSourcesOut: 'true',
        IsTablet: 'false',
        Sections: 'News,Buzz',
        OddsFormat: '1',
        NewsLang: baseQuery(env, 'en').get('lang') || '1',
      })) as Record<string, unknown>;
      return `keys: ${Object.keys(body).slice(0, 5).join(', ') || 'none'}`;
    },
  },
  {
    label: 'images',
    run: async () => {
      const response = await fetch(
        `${MEDIA}/image/upload/f_auto,w_64,h_64,q_auto,c_limit/v1/Competitions/7`,
        { signal: AbortSignal.timeout(TIMEOUT) },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const type = response.headers.get('Content-Type') || '';
      if (!type.startsWith('image/')) throw new Error(`unexpected type ${type}`);
      return type;
    },
  },
];

async function main(): Promise<void> {
  if (!DATA || !MEDIA) {
    console.error('✖ DATA_ORIGIN and MEDIA_ORIGIN are not set in .dev.vars');
    process.exit(1);
  }
  let failed = 0;
  for (const probe of probes) {
    const started = Date.now();
    try {
      const detail = await probe.run();
      console.log(`✔ ${probe.label.padEnd(15)} ${String(Date.now() - started).padStart(5)} ms  ${detail}`);
    } catch (error) {
      failed += 1;
      const reason = error instanceof Error ? error.message : 'failed';
      console.log(`✖ ${probe.label.padEnd(15)} ${String(Date.now() - started).padStart(5)} ms  ${reason}`);
    }
  }
  console.log(failed ? `\n${failed} of ${probes.length} checks failed` : '\nAll connections work');
  process.exit(failed ? 1 : 0);
}

await main();
