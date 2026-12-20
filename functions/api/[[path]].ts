import type { Env } from '../core/env';
import { baseQuery, parseLang } from '../core/env';
import {
  leagueMap,
  shapeFixture,
  shapeGroups,
  shapeMatch,
  shapeNews,
  shapeBoom,
  shapeEntities,
  shapeHighlights,
  shapeNextGame,
  shapeSuggestions,
  shapeTeam,
  shapeTransfers,
  shapePlayerProfile,
  shapeTable,
} from '../core/normalize';
import { githubConfigured } from '../core/admin-session';
import { mailStatus } from '../core/mail';
import { googleConfigured } from '../core/oauth';
import {
  configured,
  pull,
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

const ALL_SPORTS = Array.from({ length: 30 }, (_, index) => String(index + 1)).join(',');

const sportParam = (value: string | null): string => {
  if (value === 'all') return ALL_SPORTS;
  if (value && /^\d{1,2}(,\d{1,2}){0,29}$/.test(value)) return value;
  return '1';
};

const DEFAULT_LEAGUES = '11,12,17,613,572,332,13,25,573,35,5930';

const pad = (n: number): string => String(n).padStart(2, '0');

const shiftedDay = (days: number): string => {
  const date = new Date(Date.now() + days * 86400000);
  return `${pad(date.getUTCDate())}-${pad(date.getUTCMonth() + 1)}-${date.getUTCFullYear()}`;
};

const dayParam = (value: string | null): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (match) return `${match[3]}-${match[2]}-${match[1]}`;
  const now = new Date();
  return `${pad(now.getUTCDate())}-${pad(now.getUTCMonth() + 1)}-${now.getUTCFullYear()}`;
};

const COUNTRY_IDS: Record<string, string> = {
  IQ: '114', SA: '122', EG: '131', KW: '126', AE: '124', DZ: '109', MA: '110', QA: '115',
  BH: '116', OM: '117', TN: '135', JO: '118', YE: '123', SY: '122', PS: '122', LB: '11',
  LY: '161', US: '1', GB: '2', FR: '4', DE: '3', ES: '5', IT: '6', BR: '8', AR: '9', TR: '14',
};

async function route(request: Request, baseEnv: Env, segments: string[]): Promise<Response> {
  const url = new URL(request.url);
  const asked = url.searchParams.get('uc') || '';
  const env: Env = /^\d{1,4}$/.test(asked) ? { ...baseEnv, SOURCE_COUNTRY_ID: asked } : baseEnv;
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

  if (name === 'geo') {
    const code = String((request as Request & { cf?: { country?: string } }).cf?.country || '');
    return new Response(
      JSON.stringify({ country: code, uc: COUNTRY_IDS[code] || baseEnv.SOURCE_COUNTRY_ID || '114' }),
      {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'private, no-store',
        },
      },
    );
  }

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
    const sports = sportParam(url.searchParams.get('sport'));
    const query: Record<string, string> = {
      FromDate: day,
      ToDate: day,
      sports,
      FullCurrTime: 'true',
      withExpanded: 'true',
      light: 'false',
    };
    if (sports === '1') query.FavoriteCompetitions = FEATURED;
    const data = await pull(env, 'Data/Games/', lang, query);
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
    if (term.length < 2) return json({ items: [], teams: [], leagues: [] }, 60);
    const data = await pull(env, 'Data/Entities/', lang, {
      catalog: 'false',
      onlyfromcache: 'true',
      Search: term,
      limit: '15',
    });
    return json(shapeEntities(data), 300);
  }

  if (name === 'player' && segments[2]) {
    const id = segments[2];
    if (!/^\d{1,9}$/.test(id)) return fail(400, 'bad_id');
    const data = await pull(env, 'Data/Entities/Athletes/', lang, {
      athletes: id,
      fulldetails: 'true',
      UserCurrency: '2',
      NewsLang: baseQuery(env, lang).get('lang') || '1',
    });
    const profile = shapePlayerProfile(data, Number(id));
    if (!profile) return fail(404, 'missing');
    const next = await pull(env, 'Data/Entities/Athletes/NextGame/', lang, {
      athleteID: id,
      TopBM: '-1',
    })
      .then((raw) => shapeNextGame(raw, offset))
      .catch(() => null);
    return json({ ...profile, next }, 600);
  }

  if (name === 'onboarding') {
    const competitions = await pull(env, 'Data/Entities/Competitions/OnBoarding/', lang, { sid: '1' });
    const ids = new Set(DEFAULT_LEAGUES.split(','));
    for (const entry of shapeSuggestions(competitions, {}).leagues) ids.add(String(entry.id));
    const competitors = await pull(env, 'Data/Entities/Competitors/OnBoarding/', lang, {
      categorized: 'true',
      competitions: [...ids].join(','),
    }).catch(() => ({}));
    return json(shapeSuggestions(competitions, competitors), 3600);
  }

  if (name === 'team' && segments[2]) {
    const id = segments[2];
    if (!/^\d{1,9}$/.test(id)) return fail(400, 'bad_id');
    const newsLang = baseQuery(env, lang).get('lang') || '1';
    const [dashboard, news, games] = await Promise.all([
      pull(env, 'Data/Entities/Competitors/Dashboard', lang, { id }),
      pull(env, 'Data/Dashboard/Light/', lang, {
        NewsLang: newsLang,
        Competitors: id,
        Sections: 'News',
      }).catch(() => ({})),
      pull(env, 'Data/Games/', lang, {
        competitors: id,
        FullCurrTime: 'true',
        onlyvideos: 'false',
        withExpanded: 'true',
        light: 'false',
        FromDate: shiftedDay(-30),
        ToDate: shiftedDay(30),
      }).catch(() => ({})),
    ]);
    const team = shapeTeam(dashboard, news, games, env, Number(id), offset);
    if (!team) return fail(404, 'missing');
    return json(team, 600);
  }

  if (name === 'league' && segments[2]) {
    const id = segments[2];
    if (!/^\d{1,9}$/.test(id)) return fail(400, 'bad_id');
    const [table, games] = await Promise.all([
      pullTable(env, lang, id).catch(() => null),
      pull<any>(env, 'Data/Games/', lang, {
        competitions: id,
        FullCurrTime: 'true',
        onlyvideos: 'false',
        withExpanded: 'true',
        light: 'false',
        FromDate: shiftedDay(-7),
        ToDate: shiftedDay(7),
      }).catch(() => null),
    ]);
    const leagues = leagueMap(games);
    const fixtures = ((games?.Games as any[]) || [])
      .map((g) => shapeFixture(g, leagues, offset))
      .sort((a, b) => String(a.start).localeCompare(String(b.start)));
    return json(
      {
        id: Number(id),
        name: leagues.get(Number(id)) || '',
        rows: shapeTable(table),
        groups: shapeGroups(table),
        games: fixtures,
      },
      120,
    );
  }

  if (name === 'transfers') {
    const data = await pull(env, 'Data/Dashboard/Light/', lang, {
      NewsLang: baseQuery(env, lang).get('lang') || '1',
      WithTransfers: 'true',
      Sections: 'Transfers',
    });
    return json({ items: shapeTransfers(data, offset) }, 300);
  }

  if (name === 'highlights') {
    const data = await pull(env, 'Data/Games/', lang, {
      FullCurrTime: 'true',
      onlyvideos: 'true',
      withExpanded: 'true',
      light: 'false',
      sports: ALL_SPORTS,
      FromDate: shiftedDay(-30),
      ToDate: shiftedDay(1),
    });
    return json({ items: shapeHighlights(data, offset, env) }, 600);
  }

  if (name === 'boom') {
    const ids = baseQuery(env, lang).get('lang') || '1';
    const data = await pull(env, 'Data/News/', lang, {
      Lang: ids,
      OnlyInLang: 'True',
      OnlyInCountry: 'False',
      NewsType: '12',
      Competitions: '6985',
      LimitNews: 'True',
      MinNewsItems: '0',
      MaxNewsItems: '20',
    });
    return json({ items: shapeBoom(data, env, offset) }, 60);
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
    return json({ items: shapeNews(data, env, offset) }, 300);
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
