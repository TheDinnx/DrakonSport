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
    const imageUrl = item.Images?.[0]?.URL || item.ImageSource || item.image;
    out.push({
      id: item.ID,
      title: item.Title || '',
      summary: item.Description || '',
      source: item.SourceName || '',
      published: item.PublishTime || '',
      image: mediaToken(env, imageUrl),
    });
  }
  return out.filter((item) => item.title);
}
