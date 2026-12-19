import type { Env } from '../core/env';
import { baseQuery, parseLang } from '../core/env';
import {
  leagueMap,
  shapeFixture,
  shapeMatch,
  shapeNews,
  shapePlayerHits,
  shapePlayerProfile,
  shapeTable,
} from '../core/normalize';
import { githubConfigured } from '../core/admin-session';
import { mailStatus } from '../core/mail';
import { googleConfigured } from '../core/oauth';
import {
  aliases,
  configured,
  pull,
  pullFirst,
  pullMedia,
  pullRawMedia,
  pullTable,
  UpstreamError,
} from '../core/provider';

const FEATURED =
  '645,7,9,649,10,11,332,5452,13,7181,15,17,595,20,596,23,472,25,28,35,37,613,6822,103,5096,5930,6316,5421,624,6196,6071,568,570,7674,572,573';

const json = (body: unknown, ttl: number, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${Math.min(ttl, 10)}, s-maxage=${ttl}`,
      'X-Content-Type-Options': 'nosniff',
    },
  });

const fail = (status: number, code: string, extra: Record<string, unknown> = {}): Response =>
  json({ error: code, ...extra }, 0, status);

const SEARCH_PATHS = [
  'Data/Search/',
  'Data/Search/Athletes/',
  'Data/Athletes/Search/',
  'Data/Search/Full/',
  'Data/Athletes/',
];

const SEARCH_KEYS = ['query', 'Query', 'text', 'Text', 'search', 'Search', 'searchText', 'SearchText', 'term', 'q', 'name'];

const PROFILE_PATHS = [
  'Data/Athletes/',
  'Data/Athletes/Details/',
  'Data/Athletes/Athlete/',
  'Data/Athlete/',
  'Data/Athletes/Stats/',
];

const PROFILE_KEYS = ['athletes', 'Athletes', 'athleteId', 'AthleteId', 'AthleteID', 'athleteIds', 'playerId', 'PlayerID', 'id', 'ID'];

const pad = (n: number): string => String(n).padStart(2, '0');

const dayParam = (value: string | null): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (match) return `${match[3]}-${match[2]}-${match[1]}`;
  const now = new Date();
  return `${pad(now.getUTCDate())}-${pad(now.getUTCMonth() + 1)}-${now.getUTCFullYear()}`;
};

async function route(request: Request, env: Env, segments: string[]): Promise<Response> {
  const url = new URL(request.url);
  const lang = parseLang(url.searchParams.get('lang'));
  const offset = env.SOURCE_UTC_OFFSET || '+03:00';

  if (segments[0] === 'm') {
    const kind = segments[1] || '';
    const upstream =
      kind === 'raw'
        ? await pullRawMedia(env, segments[2] || '')
        : await pullMedia(env, kind, segments[2] || '', Number(url.searchParams.get('s')));
    if (!upstream || !upstream.ok) return fail(404, 'missing');
    return new Response(upstream.body, {
      headers: {
        'Content-Type': upstream.headers.get('Content-Type') || 'image/png',
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, immutable',
      },
    });
  }

  if (segments[0] !== 'v1') return fail(404, 'not_found');
  const name = segments[1];

  if (name === 'health') {
    const report: Record<string, unknown> = {
      data: configured(env),
      media: Boolean(env.MEDIA_ORIGIN),
      pepper: Boolean(env.SESSION_PEPPER),
      github: githubConfigured(env),
      google: googleConfigured(env),
      mail: await mailStatus(env).catch(() => 'untested'),
      database: false,
      upstream: null,
    };
    try {
      await env.DB.prepare('SELECT 1').first();
      report.database = true;
    } catch {
      report.database = false;
    }
    if (report.data) {
      try {
        const day = dayParam(null);
        await pull(env, 'Data/Games/', 'en', { FromDate: day, ToDate: day, sports: '1' });
        report.upstream = 200;
      } catch (error) {
        report.upstream = error instanceof UpstreamError ? error.status : 'unreachable';
      }
    }
    return json(report, 15);
  }

  if (!configured(env)) return fail(503, 'unconfigured');

  if (name === 'feed') {
    const day = dayParam(url.searchParams.get('day'));
    const data = await pull(env, 'Data/Games/', lang, {
      FromDate: day,
      ToDate: day,
      sports: '1',
      FullCurrTime: 'true',
      withExpanded: 'true',
      light: 'false',
      FavoriteCompetitions: FEATURED,
    });
    const leagues = leagueMap(data);
    const games = ((data.Games as any[]) || []).map((g) => shapeFixture(g, leagues, offset));
    const live = games.some((g) => g.status === 'live');
    return json({ day, games }, live ? 10 : 60);
  }

  if (name === 'match' && segments[2]) {
    const id = segments[2];
    if (!/^\d{1,9}$/.test(id)) return fail(400, 'bad_id');
    const safe = <T>(promise: Promise<T>) => promise.catch(() => null);
    const [gameCenter, lineup, statistics, predictions] = await Promise.all([
      safe(
        pull(env, 'Data/Games/GameCenter/', lang, {
          games: id,
          withstats: 'true',
          withexpandedstats: 'true',
          ShowNAOdds: 'true',
          WithNews: 'false',
        }),
      ),
      safe(pull(env, 'Data/Games/GameCenter/Lineup/', lang, { games: id })),
      safe(pull(env, 'Data/Games/GameCenter/Statistics/All/', lang, { GameID: id })),
      safe(pull(env, 'Data/games/Predictions/', lang, { GameID: id })),
    ]);
    const shaped = shapeMatch({ gameCenter, lineup, statistics, predictions }, env);
    if (!shaped) return fail(404, 'missing');
    return json(shaped, shaped.fixture.status === 'live' ? 10 : 60);
  }

  if (name === 'table' && segments[2]) {
    const comp = segments[2];
    if (!/^\d{1,9}$/.test(comp)) return fail(400, 'bad_id');
    const data = await pullTable(env, lang, comp);
    return json({ rows: shapeTable(data) }, 300);
  }

  if (name === 'players') {
    const term = (url.searchParams.get('q') || '').trim().slice(0, 60);
    if (term.length < 2) return json({ items: [] }, 60);
    const plans = SEARCH_PATHS.map(
      (path) =>
        [path, { ...aliases(term, SEARCH_KEYS), sports: '1', fullDetails: 'false' }] as [
          string,
          Record<string, string>,
        ],
    );
    const items = await pullFirst(env, lang, plans, (data) => {
      const hits = shapePlayerHits(data);
      return hits.length > 0 ? hits : null;
    });
    return json({ items: items || [] }, 300);
  }

  if (name === 'player' && segments[2]) {
    const id = segments[2];
    if (!/^\d{1,9}$/.test(id)) return fail(400, 'bad_id');
    const plans = PROFILE_PATHS.map(
      (path) =>
        [path, { ...aliases(id, PROFILE_KEYS), fullDetails: 'true', withStats: 'true' }] as [
          string,
          Record<string, string>,
        ],
    );
    const profile = await pullFirst(env, lang, plans, (data) =>
      shapePlayerProfile(data, Number(id)),
    );
    if (!profile) return fail(404, 'missing');
    return json(profile, 600);
  }

  if (name === 'news') {
    const data = await pull(env, 'Data/Dashboard/Light/', lang, {
      Competitions: FEATURED,
      OnlyInLang: 'true',
      OnlyInCountry: 'false',
      WithTransfers: 'true',
      FilterSourcesOut: 'true',
      IsTablet: 'false',
      Sections: 'News,Buzz',
      OddsFormat: '1',
      NewsLang: baseQuery(env, lang).get('lang') || '1',
    });
    return json({ items: shapeNews(data, env) }, 300);
  }

  return fail(404, 'not_found');
}

const staleCopy = async (cache: Cache, key: Request): Promise<Response | null> => {
  const old = await cache.match(key);
  if (!old) return null;
  const copy = new Response(old.body, old);
  copy.headers.set('X-Stale', '1');
  copy.headers.set('Cache-Control', 'public, max-age=5');
  return copy;
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params, waitUntil }) => {
  const raw = params.path;
  const segments = (Array.isArray(raw) ? raw : raw ? [raw] : []).map(String);
  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new Request(request.url, { method: 'GET' });
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  const url = new URL(request.url);
  const keepStale = segments[0] === 'v1' && segments[1] !== 'health';
  const staleKey = new Request(`${url.origin}/__stale${url.pathname}${url.search}`, {
    method: 'GET',
  });

  try {
    const response = await route(request, env, segments);
    if (response.status === 200) {
      waitUntil(cache.put(cacheKey, response.clone()));
      if (keepStale) {
        const copy = new Response(response.clone().body, response);
        copy.headers.set('Cache-Control', 'public, max-age=86400');
        waitUntil(cache.put(staleKey, copy));
      }
    }
    return response;
  } catch (error) {
    const stale = keepStale ? await staleCopy(cache, staleKey) : null;
    if (stale) return stale;
    if (error instanceof UpstreamError) return fail(502, 'upstream', { status: error.status });
    return fail(500, 'internal');
  }
};
