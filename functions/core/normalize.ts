import { mediaToken } from './provider';
import type { Env } from './env';

export type Status = 'live' | 'finished' | 'scheduled';

export interface Side {
  id: number;
  name: string;
  score: number | null;
}

export interface Fixture {
  id: number;
  leagueId: number;
  league: string;
  sport: number;
  start: string | null;
  channels: Array<{ id: number; name: string }>;
  status: Status;
  clock: string;
  home: Side;
  away: Side;
}

const STAMP = /(\d{2})-(\d{2})-(\d{4})[ T](\d{2}):(\d{2})/;

export const toIso = (raw: unknown, offset: string): string | null => {
  if (typeof raw !== 'string') return null;
  const match = STAMP.exec(raw);
  if (match) {
    const [, d, m, y, hh, mm] = match;
    const value = new Date(`${y}-${m}-${d}T${hh}:${mm}:00${offset}`);
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const direct = new Date(raw);
  return Number.isNaN(direct.getTime()) ? null : direct.toISOString();
};

const isFinished = (g: any): boolean =>
  g.IsFinished === true || g.StatusGroup === 3 || [3, 4, 5].includes(g.STID);

const isLive = (g: any): boolean =>
  !isFinished(g) && (g.Active === true || g.StatusGroup === 2 || [10, 11, 12, 15].includes(g.STID));

const channelsOf = (g: any): Array<{ id: number; name: string }> => {
  const holder = [g?.TVNetworks, g?.TVs, g?.Broadcasters].find((list) => Array.isArray(list) && list.length);
  const out: Array<{ id: number; name: string }> = [];
  const seen = new Set<number>();
  for (const entry of holder || []) {
    const id = Number(entry?.ID ?? entry?.id ?? entry?.TVID ?? 0);
    const name = String(entry?.Name ?? entry?.name ?? entry?.TVName ?? '').trim();
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name });
  }
  return out.slice(0, 4);
};

export function shapeFixture(g: any, leagues: Map<number, string>, offset: string): Fixture {
  const comps: any[] = g.Comps || [];
  const swapped = (g.HomeAwayTeamOrder ?? 1) === 2;
  const h = comps[swapped ? 1 : 0] || {};
  const a = comps[swapped ? 0 : 1] || {};
  const scores: any[] = g.Scrs || [];
  const read = (index: number): number | null => {
    const value = scores[index];
    return typeof value === 'number' && value >= 0 ? value : null;
  };
  const live = isLive(g);
  const done = isFinished(g);
  const status: Status = live ? 'live' : done ? 'finished' : 'scheduled';
  const clock = live ? String(g.GTD || (g.GT ? `${g.GT}'` : 'LIVE')) : '';
  return {
    id: g.ID,
    leagueId: g.Comp,
    league: leagues.get(g.Comp) || '',
    sport: Number(g.SportID ?? g.SID ?? 1) || 1,
    start: toIso(g.STime, offset),
    channels: channelsOf(g),
    status,
    clock,
    home: {
      id: h.ID,
      name: h.Name || '',
      score: status === 'scheduled' ? null : read(swapped ? 1 : 0),
    },
    away: {
      id: a.ID,
      name: a.Name || '',
      score: status === 'scheduled' ? null : read(swapped ? 0 : 1),
    },
  };
}

export const leagueMap = (data: any): Map<number, string> => {
  const map = new Map<number, string>();
  for (const comp of data?.Competitions || []) if (comp?.ID) map.set(comp.ID, comp.Name || '');
  return map;
};

const POSITIONS: Record<number, string> = { 1: 'gk', 2: 'df', 3: 'mf', 4: 'fw' };

const shapePlayer = (p: any) => ({
  id: p.AthleteID || p.ID || 0,
  name: p.PlayerSName || p.PlayerName || p.ShortName || p.Name || '',
  number: p.JerseyNum ?? p.JerseyNumber ?? null,
  country: p.NationalityId ?? p.NationalityID ?? p.CountryId ?? p.CountryID ?? 0,
  role: POSITIONS[p.Position] || 'na',
});

const shapeLineup = (lineup: any, fallbackCoach: any) => {
  const players: any[] = lineup?.Players || [];
  const coach = lineup?.Coach || fallbackCoach || {};
  return {
    formation: lineup?.Formation || '',
    coach: coach.Name || coach.ShortName || coach.SName || coach.PlayerSName || '',
    coachId: coach.AthleteID || coach.PlayerID || coach.CoachID || coach.ID || 0,
    starters: players
      .filter((p) => p.Status === 1)
      .map(shapePlayer)
      .sort((x, y) => roleOrder(x.role) - roleOrder(y.role)),
    bench: players.filter((p) => p.Status === 2).map(shapePlayer),
  };
};

const roleOrder = (role: string): number => ['gk', 'df', 'mf', 'fw', 'na'].indexOf(role);

const eventKind = (type: unknown): 'goal' | 'yellow' | 'red' | 'other' =>
  type === 0 ? 'goal' : type === 1 ? 'yellow' : type === 2 ? 'red' : 'other';

export function shapeMatch(payload: any, env: Env) {
  const offset = env.SOURCE_UTC_OFFSET || '+03:00';
  const center = payload.gameCenter?.Games?.[0];
  const leagues = leagueMap(payload.gameCenter);
  if (!center) return null;
  const fixture = shapeFixture(center, leagues, offset);

  const venue = center.Venue
    ? {
        id: center.Venue.ID || 0,
        name: center.Venue.Name || '',
        city: center.Venue.City || '',
        capacity: center.Venue.Capacity || 0,
      }
    : null;

  const events = ((center.Events as any[]) || []).map((e) => ({
    minute: String(e.GTD || (e.GT != null ? `${e.GT}'` : '')),
    side: e.Comp === 1 ? 'home' : 'away',
    kind: eventKind(e.Type),
    player: e.Player || '',
  }));

  const lineupList: any[] = payload.lineup?.Lineups || center.Lineups || [];
  const homeRaw = lineupList.find((l) => l.CompNum === 1);
  const awayRaw = lineupList.find((l) => l.CompNum === 2);
  const lineups =
    homeRaw || awayRaw
      ? {
          home: shapeLineup(homeRaw, center.HomeCoach),
          away: shapeLineup(awayRaw, center.AwayCoach),
        }
      : null;

  const groups: any[] = payload.statistics?.Statistics || [];
  const primary = groups.find((g) => g.FilterId === -1) || groups[0];
  const names = new Map<number, string>();
  for (const t of payload.statistics?.StatisticTypes || []) names.set(t.ID, t.Name);
  const stats = ((primary?.Statistics as any[]) || []).map((s) => {
    const home = String(s.Vals?.[0] ?? '0');
    const away = String(s.Vals?.[1] ?? '0');
    const hv = parseFloat(home.replace('%', '')) || 0;
    const av = parseFloat(away.replace('%', '')) || 0;
    const total = hv + av;
    return {
      label: names.get(s.Type) || '',
      home,
      away,
      homeShare: total > 0 ? hv / total : 0.5,
    };
  });

  const values: any[] = payload.predictions?.Predictions?.[0]?.Values || [];
  const forecast =
    values.length >= 3
      ? {
          home: Math.round((values[0]?.Percentage || 0) * 100),
          draw: Math.round((values[1]?.Percentage || 0) * 100),
          away: Math.round((values[2]?.Percentage || 0) * 100),
        }
      : values.length === 2
        ? {
            home: Math.round((values[0]?.Percentage || 0) * 100),
            draw: 0,
            away: Math.round((values[1]?.Percentage || 0) * 100),
          }
        : null;

  return { fixture, venue, events, lineups, stats: stats.filter((s) => s.label), forecast };
}

const tableRows = (rows: any[]) =>
  rows
    .map((row) => ({
      rank: row.Position || 0,
      teamId: row.Competitor?.ID || 0,
      team: row.Competitor?.Name || row.Competitor?.TitleName || '',
      played: row.GamePlayed || 0,
      won: row.GamesWon || 0,
      drawn: row.GamesEven || 0,
      lost: row.GamesLost || 0,
      goals: row.Goals || '0:0',
      diff: row.Ratio || 0,
      points: row.Points || 0,
    }))
    .sort((x, y) => x.rank - y.rank);

export function shapeTable(data: any) {
  const filled = (data?.Tables || []).find((table: any) => table?.TableRows?.length);
  return tableRows(filled?.TableRows || []);
}

export function shapeGroups(data: any) {
  return (data?.Tables || [])
    .filter((table: any) => table?.TableRows?.length)
    .map((table: any, index: number) => ({
      name: String(table.Name || table.GroupName || table.Title || table.Group || '').trim() || String(index + 1),
      rows: tableRows(table.TableRows),
    }));
}

const IMAGE_KEY = /image|img|thumb|photo|pic|cover/i;
const IMAGE_FILE = /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i;

const asUrl = (value: unknown): string | null => {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    const inner = value as Record<string, unknown>;
    return asUrl(inner.URL ?? inner.Url ?? inner.url ?? inner.Src ?? inner.src ?? inner.Link);
  }
  return null;
};

export const firstImage = (item: any): string | null => {
  const list = Array.isArray(item?.Images) ? item.Images : [];
  for (const entry of list) {
    const found = asUrl(entry);
    if (found) return found;
  }
  for (const key of Object.keys(item || {})) {
    if (!IMAGE_KEY.test(key)) continue;
    const value = item[key];
    const found = Array.isArray(value) ? asUrl(value[0]) : asUrl(value);
    if (found && (found.startsWith('/') || found.startsWith('http'))) return found;
  }
  for (const key of Object.keys(item || {})) {
    const value = item[key];
    if (typeof value === 'string' && /^(https?:)?\/\//.test(value) && IMAGE_FILE.test(value)) {
      return value;
    }
  }
  return null;
};

const bodyOf = (item: any): string => {
  for (const key of ['Content', 'Body', 'Text', 'FullText', 'Article', 'Details']) {
    const value = item?.[key];
    if (typeof value === 'string' && value.trim()) {
      return value.replace(/<[^>]*>/g, ' ').replace(/\s+\n/g, '\n').replace(/[ \t]+/g, ' ').trim().slice(0, 6000);
    }
  }
  return '';
};

const safeLink = (value: unknown): string | null =>
  typeof value === 'string' && /^https?:\/\//i.test(value) ? value : null;

const HAS_ZONE = /(Z|[+-]\d{2}:?\d{2})$/;

export const publishedIso = (raw: unknown, offset: string): string | null => {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(value)) {
    const stamped = value.replace(' ', 'T');
    const parsed = new Date(HAS_ZONE.test(stamped) ? stamped : `${stamped.slice(0, 19)}${offset}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  return toIso(value, offset);
};

export function shapeNews(data: any, env: Env, offset = '+00:00') {
  const items: any[] = [];
  for (const section of data?.Sections || []) {
    if (Array.isArray(section?.Data?.Items)) items.push(...section.Data.Items);
  }
  const seen = new Set<number>();
  const out = [];
  for (const item of items) {
    if (!item?.ID || seen.has(item.ID)) continue;
    seen.add(item.ID);
    out.push({
      id: item.ID,
      title: item.Title || '',
      summary: item.Description || '',
      source: item.SourceName || '',
      published: item.PublishTime || '',
      publishedAt: publishedIso(item.PublishTime, offset),
      body: bodyOf(item),
      image: mediaToken(env, firstImage(item)),
      url: safeLink(item.URL ?? item.Url ?? item.Link ?? item.ShareLink ?? item.ShareUrl),
    });
  }
  return out.filter((item) => item.title);
}

const lowered = (record: any): Record<string, any> => {
  const out: Record<string, any> = {};
  if (record && typeof record === 'object') {
    for (const key of Object.keys(record)) out[key.toLowerCase()] = record[key];
  }
  return out;
};

const field = (record: any, ...names: string[]): any => {
  const map = lowered(record);
  for (const name of names) {
    const value = map[name.toLowerCase()];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
};

const text = (value: unknown): string => {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (value && typeof value === 'object') {
    return text(field(value, 'name', 'title', 'label', 'text', 'value', 'shortname'));
  }
  return '';
};

const numeric = (value: unknown): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 0;
};

const NAME_KEYS = ['name', 'playername', 'playersname', 'shortname', 'psname', 'sname', 'title'];
const ID_KEYS = ['athleteid', 'playerid', 'id'];
const PERSON_KEY = /athlete|player/i;

const looksLikePerson = (record: any): boolean =>
  record &&
  typeof record === 'object' &&
  numeric(field(record, ...ID_KEYS)) > 0 &&
  text(field(record, ...NAME_KEYS)) !== '';

const walk = (node: any, key: string, depth: number, visit: (key: string, list: any[]) => void): void => {
  if (depth > 6 || !node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    visit(key, node);
    for (const entry of node) walk(entry, key, depth + 1, visit);
    return;
  }
  for (const name of Object.keys(node)) walk(node[name], name, depth + 1, visit);
};

const collectPeople = (node: any): any[] => {
  const out: any[] = [];
  walk(node, '', 0, (key, list) => {
    if (!PERSON_KEY.test(key)) return;
    for (const entry of list) if (looksLikePerson(entry)) out.push(entry);
  });
  return out;
};

const namesFor = (data: any, pattern: RegExp): Map<number, string> => {
  const out = new Map<number, string>();
  walk(data, '', 0, (key, list) => {
    if (!pattern.test(key)) return;
    for (const entry of list) {
      const id = numeric(field(entry, 'id', 'competitorid', 'countryid'));
      const name = text(field(entry, 'name', 'shortname', 'longname'));
      if (id && name && !out.has(id)) out.set(id, name);
    }
  });
  return out;
};

const teamOf = (record: any): { id: number; name: string } => {
  const nested = field(record, 'club', 'team', 'competitor', 'currentclub', 'currentteam');
  const direct = field(record, 'clubid', 'teamid', 'competitorid', 'currentclubid', 'currentteamid');
  const id = numeric(direct ?? (typeof nested === 'object' ? field(nested, 'id') : nested));
  const named = field(record, 'clubname', 'teamname', 'competitorname', 'currentclubname');
  return { id, name: text(named ?? (typeof nested === 'object' ? nested : '')) };
};

const POSITION_LABELS: Record<number, string> = { 1: 'gk', 2: 'df', 3: 'mf', 4: 'fw' };

const positionOf = (record: any): { label: string; role: string } => {
  const raw = field(record, 'positionname', 'position', 'positiontitle', 'role');
  const label =
    typeof raw === 'string' && Number.isNaN(Number(raw)) ? raw.trim() : text(field(raw, 'name'));
  const code = numeric(typeof raw === 'object' ? field(raw, 'id') : raw);
  return { label, role: POSITION_LABELS[code] || '' };
};

export function shapePlayerHits(data: any) {
  const clubs = namesFor(data, /competitor|club|team/i);
  const seen = new Set<number>();
  const hits = [];
  for (const record of collectPeople(data)) {
    const id = numeric(field(record, ...ID_KEYS));
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const team = teamOf(record);
    const position = positionOf(record);
    hits.push({
      id,
      name: text(field(record, ...NAME_KEYS)),
      team: team.name || clubs.get(team.id) || '',
      teamId: team.id,
      position: position.label,
      role: position.role,
      country: numeric(field(record, 'nationalityid', 'countryid')),
    });
  }
  return hits.slice(0, 40);
}

const labelOf = (entry: any): string =>
  text(field(entry, 'name', 'title', 'label', 'typename', 'statname', 'text'));

const seasonStats = (record: any, data: any): Array<{ label: string; value: string }> => {
  const types = new Map<number, string>();
  walk(data, '', 0, (key, list) => {
    if (!/statistictypes?$/i.test(key)) return;
    for (const entry of list) {
      const id = numeric(field(entry, 'id'));
      const name = labelOf(entry);
      if (id && name) types.set(id, name);
    }
  });
  const blocks = field(record, 'stats', 'statistics');
  const rows = Array.isArray(blocks) ? field(blocks[0], 'stats', 'statistics') : null;
  const out: Array<{ label: string; value: string }> = [];
  const seen = new Set<string>();
  for (const row of Array.isArray(rows) ? rows : []) {
    const label = types.get(numeric(field(row, 't', 'type', 'typeid'))) || labelOf(row);
    const value = text(field(row, 'v', 'value', 'val'));
    if (!label || !value || seen.has(label)) continue;
    seen.add(label);
    out.push({ label, value });
  }
  return out.slice(0, 40);
};

const trophyList = (record: any): Array<{ label: string; value: string }> => {
  const holder = field(record, 'trophies');
  const categories = Array.isArray(holder) ? holder : field(holder, 'categories');
  const totals = new Map<string, number>();
  for (const category of Array.isArray(categories) ? categories : []) {
    const inner = field(category, 'trophies');
    for (const trophy of Array.isArray(inner) ? inner : []) {
      const count = numeric(field(trophy, 'num', 'count')) || 1;
      const name = labelOf(trophy) || labelOf(category);
      if (name) totals.set(name, (totals.get(name) || 0) + count);
    }
  }
  return [...totals.entries()].slice(0, 30).map(([label, value]) => ({ label, value: String(value) }));
};

const dateOnly = (value: unknown): string => {
  const raw = text(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw) || /^(\d{2})[-/](\d{2})[-/](\d{4})/.exec(raw);
  if (!match) return '';
  return match[1].length === 4
    ? `${match[1]}-${match[2]}-${match[3]}`
    : `${match[3]}-${match[2]}-${match[1]}`;
};

const unitValue = (value: unknown, unit: string): string => {
  const raw = text(value);
  if (!raw) return '';
  return /^\d+(\.\d+)?$/.test(raw) ? `${raw} ${unit}` : raw;
};

const footOf = (value: unknown): string => {
  const raw = text(value);
  if (raw === '1') return 'left';
  if (raw === '2') return 'right';
  if (raw === '3') return 'both';
  return /^\d+$/.test(raw) ? '' : raw;
};

export function shapePlayerProfile(data: any, wanted: number) {
  const direct = [data?.Athlete, data?.athlete, data?.Player, data?.player, data].filter(
    looksLikePerson,
  );
  const record = [...collectPeople(data), ...direct].find(
    (entry) => numeric(field(entry, ...ID_KEYS)) === wanted,
  );
  if (!record) return null;
  const clubs = namesFor(data, /competitor|club|team/i);
  const countries = namesFor(data, /countr/i);
  const team = teamOf(record);
  const position = positionOf(record);
  const countryField = field(record, 'nationality', 'country');
  const countryId = numeric(
    field(record, 'nationalityid', 'countryid') ??
      (typeof countryField === 'object' ? field(countryField, 'id') : null),
  );
  const own = seasonStats(record, data);
  return {
    id: wanted,
    name: text(field(record, ...NAME_KEYS)),
    team: team.name || clubs.get(team.id) || '',
    teamId: team.id,
    position: position.label,
    role: position.role,
    number: field(record, 'jerseynum', 'jerseynumber', 'shirtnumber', 'number') ?? null,
    countryId,
    country:
      text(field(record, 'nationalityname', 'countryname') ?? countryField) ||
      countries.get(countryId) ||
      '',
    age: numeric(field(record, 'age')),
    birth: dateOnly(field(record, 'birthdate', 'birthday', 'dateofbirth', 'dob')),
    height: unitValue(field(record, 'height'), 'cm'),
    weight: unitValue(field(record, 'weight'), 'kg'),
    foot: footOf(field(record, 'foot', 'preferredfoot', 'strongfoot')),
    value: text(field(record, 'marketvalue', 'marketvaluedisplay', 'transfervalue')),
    contract: dateOnly(field(record, 'contractuntil', 'contractend', 'contractexpiry', 'contract')),
    stats: own,
    trophies: trophyList(record),
  };
}

const arraysWith = (data: any, pattern: RegExp, accept: (entry: any) => boolean): any[] => {
  const out: any[] = [];
  walk(data, '', 0, (key, list) => {
    if (!pattern.test(key)) return;
    for (const entry of list) if (accept(entry)) out.push(entry);
  });
  return out;
};

const hasIdName = (entry: any): boolean =>
  entry && typeof entry === 'object' && numeric(field(entry, 'id')) > 0 && text(field(entry, 'name', 'shortname', 'longname')) !== '';

const entityRows = (data: any, pattern: RegExp) => {
  const countries = namesFor(data, /countr/i);
  const seen = new Set<number>();
  const out = [];
  for (const entry of arraysWith(data, pattern, hasIdName)) {
    const id = numeric(field(entry, 'id'));
    if (seen.has(id)) continue;
    seen.add(id);
    const countryId = numeric(field(entry, 'countryid', 'cid', 'nationalityid'));
    out.push({
      id,
      name: text(field(entry, 'name', 'shortname', 'longname')),
      country: countries.get(countryId) || '',
      countryId,
      national: numeric(field(entry, 'type')) === 2,
    });
  }
  return out;
};

export function shapeEntities(data: any) {
  return {
    items: shapePlayerHits(data),
    teams: entityRows(data, /competitor/i).slice(0, 15),
    leagues: entityRows(data, /competition/i).slice(0, 15),
  };
}

export function shapeSuggestions(competitions: any, competitors: any) {
  return {
    leagues: entityRows(competitions, /competition/i).slice(0, 24),
    teams: entityRows(competitors, /competitor/i).slice(0, 40),
  };
}

const findById = (data: any, id: number): any => {
  let found: any = null;
  const scan = (node: any, depth: number): void => {
    if (found || depth > 6 || !node || typeof node !== 'object') return;
    if (!Array.isArray(node) && numeric(field(node, 'id')) === id && text(field(node, 'name')) !== '') {
      found = node;
      return;
    }
    for (const key of Object.keys(node)) scan(node[key], depth + 1);
  };
  scan(data, 0);
  return found;
};

const shapeSquad = (data: any) => {
  const seen = new Set<number>();
  const out = [];
  for (const record of collectPeople(data)) {
    const id = numeric(field(record, ...ID_KEYS));
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const position = positionOf(record);
    out.push({
      id,
      name: text(field(record, ...NAME_KEYS)),
      position: position.label,
      role: position.role,
      number: field(record, 'jerseynum', 'jerseynumber', 'shirtnumber', 'number') ?? null,
      country: numeric(field(record, 'nationalityid', 'countryid')),
    });
  }
  return out.slice(0, 80);
};

export function shapeTeam(dashboard: any, news: any, games: any, env: Env, id: number, offset: string) {
  const record = findById(dashboard, id);
  if (!record) return null;
  const countries = namesFor(dashboard, /countr/i);
  const countryId = numeric(field(record, 'countryid', 'cid'));
  const venue = field(record, 'venue', 'mainvenue', 'stadium');
  const row = arraysWith(dashboard, /row/i, (entry) => numeric(field(field(entry, 'competitor'), 'id')) === id)[0];
  return {
    id,
    name: text(field(record, 'name', 'longname', 'shortname')),
    countryId,
    country: countries.get(countryId) || text(field(record, 'countryname')),
    venue: venue && typeof venue === 'object'
      ? {
          name: text(field(venue, 'name')),
          city: text(field(venue, 'city', 'cityname')),
          capacity: numeric(field(venue, 'capacity', 'seatingcapacity')),
        }
      : null,
    standing: row
      ? {
          rank: numeric(field(row, 'position')),
          played: numeric(field(row, 'gameplayed')),
          won: numeric(field(row, 'gameswon')),
          drawn: numeric(field(row, 'gameseven')),
          lost: numeric(field(row, 'gameslost')),
          points: numeric(field(row, 'points')),
        }
      : null,
    trophies: trophyList(record).length ? trophyList(record) : trophyList(dashboard),
    news: shapeNews(news, env, offset).slice(0, 12),
    squad: shapeSquad(dashboard),
    groups: shapeGroups(dashboard),
    games: ((games?.Games as any[]) || [])
      .map((game) => shapeFixture(game, leagueMap(games), offset))
      .sort((x, y) => String(x.start).localeCompare(String(y.start))),
  };
}

const personName = (entry: any, athletes: Map<number, string>): string => {
  const direct = text(
    field(entry, 'playername', 'playersname', 'athletename', 'playerfullname', 'name', 'sname'),
  );
  if (direct) return direct;
  const nested = field(entry, 'athlete', 'player');
  if (nested && typeof nested === 'object') {
    const inner = text(field(nested, 'name', 'shortname'));
    if (inner) return inner;
  }
  return athletes.get(numeric(field(entry, 'athleteid', 'playerid'))) || '';
};

export function shapeTransfers(data: any, offset = '+00:00') {
  const clubs = namesFor(data, /competitor/i);
  const athletes = namesFor(data, /athlete|player/i);
  const rows = arraysWith(data, /transfers?$/i, (entry) => entry && typeof entry === 'object');
  const out = [];
  const seen = new Set<string>();
  for (const entry of rows) {
    const athleteId = numeric(field(entry, 'athleteid', 'playerid'));
    const from = numeric(field(entry, 'origincompetitorid', 'originid', 'fromid', 'origin'));
    const to = numeric(field(entry, 'targetcompetitorid', 'targetid', 'toid', 'target'));
    const when = field(entry, 'time', 'date', 'transferdate', 'publishtime');
    const key = `${numeric(field(entry, 'id'))}-${athleteId}-${from}-${to}-${text(when)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: numeric(field(entry, 'id')),
      athleteId,
      player: personName(entry, athletes),
      from: { id: from, name: clubs.get(from) || '' },
      to: { id: to, name: clubs.get(to) || '' },
      price: text(field(entry, 'price', 'fee', 'pricetext')),
      status: text(field(entry, 'statustext', 'statusname', 'status')),
      time: text(when),
      at: publishedIso(when, offset),
    });
  }
  return out.filter((entry) => entry.player).slice(0, 120);
}

const YOUTUBE = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/;

export function shapeHighlights(data: any, offset: string, env: Env) {
  const leagues = leagueMap(data);
  const out = [];
  for (const game of data?.Games || []) {
    const videos: any[] = Array.isArray(game?.Videos) ? game.Videos : [];
    const comps: any[] = game.Comps || [];
    const swapped = (game.HomeAwayTeamOrder ?? 1) === 2;
    const home = comps[swapped ? 1 : 0] || {};
    const away = comps[swapped ? 0 : 1] || {};
    for (const video of videos) {
      const link = text(field(video, 'url', 'videourl', 'link'));
      const match = YOUTUBE.exec(link);
      if (!match) continue;
      out.push({
        id: `${game.ID}-${match[1]}`,
        gameId: game.ID,
        title: text(field(video, 'title', 'name')) || `${home.Name || ''} - ${away.Name || ''}`,
        league: leagues.get(game.Comp) || '',
        home: { id: home.ID || 0, name: home.Name || '' },
        away: { id: away.ID || 0, name: away.Name || '' },
        videoId: match[1],
        thumb: mediaToken(env, `https://img.youtube.com/vi/${match[1]}/hqdefault.jpg`),
        time: toIso(game.STime, offset),
      });
      break;
    }
  }
  return out.slice(0, 40);
}

const clean = (value: string): string =>
  value.replace(/https?:\/\/\S+/g, '').replace(/#\S+/g, '').replace(/\s+/g, ' ').trim();

export function shapeBoom(data: any, env: Env, offset = '+00:00') {
  const rows = arraysWith(data, /news|items/i, (entry) => entry && typeof entry === 'object' && numeric(field(entry, 'id')) > 0);
  const seen = new Set<number>();
  const out = [];
  for (const entry of rows) {
    const id = numeric(field(entry, 'id'));
    if (seen.has(id)) continue;
    seen.add(id);
    const title = clean(text(field(entry, 'title', 'description')));
    if (!title) continue;
    out.push({
      id,
      title: title.length > 120 ? `${title.slice(0, 117)}...` : title,
      summary: clean(text(field(entry, 'description'))),
      source: text(field(entry, 'sourcename')),
      published: text(field(entry, 'publishtime', 'pubdate')),
      publishedAt: publishedIso(field(entry, 'publishtime', 'pubdate'), offset),
      body: bodyOf(entry),
      image: mediaToken(env, firstImage(entry)),
      url: safeLink(field(entry, 'url', 'link', 'sharelink')),
    });
  }
  return out.slice(0, 30);
}

export function shapeNextGame(data: any, offset: string) {
  const game = field(data, 'game') ?? (Array.isArray(data?.Games) ? data.Games[0] : null);
  if (!game || typeof game !== 'object' || !game.ID) return null;
  return shapeFixture(game, leagueMap(data), offset);
}
