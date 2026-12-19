import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadStore } from './lib/config.ts';
import { baseQuery, type Env } from '../../functions/core/env.ts';
import { shapePlayerHits, shapePlayerProfile } from '../../functions/core/normalize.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const TERM = process.argv[2] || 'messi';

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
const DATA = (vars.DATA_ORIGIN || '').replace(/\/+$/, '');
const env = { SOURCE_TZ_ID: vars.SOURCE_TZ_ID, SOURCE_COUNTRY_ID: vars.SOURCE_COUNTRY_ID } as Env;

const SEARCH = ['Data/Search/', 'Data/Search/Athletes/', 'Data/Athletes/Search/', 'Data/Search/Full/', 'Data/Athletes/'];
const SEARCH_KEYS = ['query', 'Query', 'text', 'Text', 'search', 'Search', 'searchText', 'SearchText', 'term', 'q', 'name'];
const PROFILE = ['Data/Athletes/', 'Data/Athletes/Details/', 'Data/Athletes/Athlete/', 'Data/Athlete/', 'Data/Athletes/Stats/'];
const PROFILE_KEYS = ['athletes', 'Athletes', 'athleteId', 'AthleteId', 'AthleteID', 'athleteIds', 'playerId', 'PlayerID', 'id', 'ID'];

const call = async (path: string, extra: Record<string, string>): Promise<unknown> => {
  const query = baseQuery(env, 'en');
  for (const [key, value] of Object.entries(extra)) query.set(key, value);
  const headers: Record<string, string> = { Accept: 'application/json', Referer: `${DATA}/` };
  if (vars.UPSTREAM_UA) headers['User-Agent'] = vars.UPSTREAM_UA;
  const response = await fetch(`${DATA}/${path}?${query.toString()}`, {
    headers,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

const keys = (body: unknown): string =>
  body && typeof body === 'object' ? Object.keys(body).slice(0, 8).join(', ') : 'none';

const fill = (value: string, names: string[]): Record<string, string> =>
  Object.fromEntries(names.map((name) => [name, value]));

async function main(): Promise<void> {
  if (!DATA) {
    console.error('✖ DATA_ORIGIN is not set');
    process.exit(1);
  }
  let first = 0;
  for (const path of SEARCH) {
    try {
      const body = await call(path, { ...fill(TERM, SEARCH_KEYS), sports: '1' });
      const hits = shapePlayerHits(body);
      if (hits[0] && !first) first = hits[0].id;
      console.log(`${hits.length ? '✔' : '•'} search ${path.padEnd(26)} ${hits.length} players  keys: ${keys(body)}`);
    } catch (error) {
      console.log(`✖ search ${path.padEnd(26)} ${error instanceof Error ? error.message : 'failed'}`);
    }
  }
  if (!first) {
    console.log('\nNo search path returned players. Send this output to the developer.');
    process.exit(1);
  }
  for (const path of PROFILE) {
    try {
      const body = await call(path, { ...fill(String(first), PROFILE_KEYS), fullDetails: 'true', withStats: 'true' });
      const profile = shapePlayerProfile(body, first);
      console.log(`${profile ? '✔' : '•'} profile ${path.padEnd(26)} ${profile ? profile.name : 'no match'}  keys: ${keys(body)}`);
    } catch (error) {
      console.log(`✖ profile ${path.padEnd(26)} ${error instanceof Error ? error.message : 'failed'}`);
    }
  }
}

await main();
