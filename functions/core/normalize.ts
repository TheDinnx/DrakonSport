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
  start: string | null;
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
    start: toIso(g.STime, offset),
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
      : null;

  return { fixture, venue, events, lineups, stats: stats.filter((s) => s.label), forecast };
}

export function shapeTable(data: any) {
  const filled = (data?.Tables || []).find((table: any) => table?.TableRows?.length);
  const rows: any[] = filled?.TableRows || [];
  return rows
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
    .sort((a, b) => a.rank - b.rank);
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

const safeLink = (value: unknown): string | null =>
  typeof value === 'string' && /^https?:\/\//i.test(value) ? value : null;

export function shapeNews(data: any, env: Env) {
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

const collectPeople = (node: any, key: string, depth: number, out: any[]): void => {
  if (depth > 5 || !node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    if (PERSON_KEY.test(key)) {
      for (const entry of node) if (looksLikePerson(entry)) out.push(entry);
    }
    for (const entry of node) collectPeople(entry, key, depth + 1, out);
    return;
  }
  for (const name of Object.keys(node)) collectPeople(node[name], name, depth + 1, out);
};

const teamOf = (record: any): { id: number; name: string } => {
  const nested = field(record, 'club', 'team', 'competitor', 'currentclub', 'currentteam');
  const id = numeric(
    field(record, 'clubid', 'teamid', 'competitorid', 'currentclubid', 'currentteamid') ??
      field(nested, 'id', 'competitorid'),
  );
  const name = text(
    field(record, 'clubname', 'teamname', 'competitorname', 'currentclubname') ?? nested,
  );
  return { id, name };
};

const POSITION_LABELS: Record<number, string> = { 1: 'gk', 2: 'df', 3: 'mf', 4: 'fw' };

const positionOf = (record: any): { label: string; role: string } => {
  const raw = field(record, 'positionname', 'position', 'positiontitle', 'role');
  const label = typeof raw === 'string' && Number.isNaN(Number(raw)) ? raw.trim() : text(field(raw, 'name'));
  const code = numeric(typeof raw === 'object' ? field(raw, 'id') : raw);
  return { label, role: POSITION_LABELS[code] || '' };
};

export function shapePlayerHits(data: any) {
  const found: any[] = [];
  collectPeople(data, '', 0, found);
  const seen = new Set<number>();
  const hits = [];
  for (const record of found) {
    const id = numeric(field(record, ...ID_KEYS));
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const team = teamOf(record);
    const position = positionOf(record);
    hits.push({
      id,
      name: text(field(record, ...NAME_KEYS)),
      team: team.name,
      teamId: team.id,
      position: position.label,
      role: position.role,
      country: numeric(field(record, 'nationalityid', 'countryid')),
    });
  }
  return hits.slice(0, 40);
}

const PAIR_KEY = /stat|detail|propert|fact|info|season|career|honor/i;

const collectPairs = (record: any): Array<{ label: string; value: string }> => {
  const out: Array<{ label: string; value: string }> = [];
  const seen = new Set<string>();
  for (const key of Object.keys(record || {})) {
    if (!PAIR_KEY.test(key) || !Array.isArray(record[key])) continue;
    for (const entry of record[key]) {
      const label = text(field(entry, 'name', 'title', 'label', 'typename', 'statname'));
      const value = text(field(entry, 'value', 'val', 'displayvalue', 'text'));
      if (!label || !value || seen.has(label)) continue;
      seen.add(label);
      out.push({ label, value });
    }
  }
  return out.slice(0, 40);
};

const dateOnly = (value: unknown): string => {
  const raw = text(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw) || /^(\d{2})-(\d{2})-(\d{4})/.exec(raw);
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

export function shapePlayerProfile(data: any, wanted: number) {
  const pool: any[] = [];
  collectPeople(data, '', 0, pool);
  const direct = [data?.Athlete, data?.athlete, data?.Player, data?.player, data?.Data, data].filter(
    looksLikePerson,
  );
  const record = [...pool, ...direct].find(
    (entry) => numeric(field(entry, ...ID_KEYS)) === wanted,
  );
  if (!record) return null;
  const team = teamOf(record);
  const position = positionOf(record);
  const countryField = field(record, 'nationality', 'country');
  const pairs = collectPairs(record);
  return {
    id: wanted,
    name: text(field(record, ...NAME_KEYS)),
    team: team.name,
    teamId: team.id,
    position: position.label,
    role: position.role,
    number: field(record, 'jerseynum', 'jerseynumber', 'shirtnumber', 'number') ?? null,
    countryId: numeric(field(record, 'nationalityid', 'countryid') ?? field(countryField, 'id')),
    country: text(field(record, 'nationalityname', 'countryname') ?? countryField),
    age: numeric(field(record, 'age')),
    birth: dateOnly(field(record, 'birthdate', 'birthday', 'dateofbirth', 'dob')),
    height: unitValue(field(record, 'height'), 'cm'),
    weight: unitValue(field(record, 'weight'), 'kg'),
    foot: text(field(record, 'preferredfoot', 'foot', 'strongfoot')),
    value: text(field(record, 'marketvalue', 'value', 'transfervalue')),
    contract: dateOnly(field(record, 'contractuntil', 'contractend', 'contractexpiry')),
    stats: pairs,
  };
}
