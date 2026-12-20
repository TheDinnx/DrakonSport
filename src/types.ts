export type Lang = 'en' | 'ar';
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
  channels: { id: number; name: string }[];
  status: Status;
  clock: string;
  home: Side;
  away: Side;
}

export interface Feed {
  day: string;
  games: Fixture[];
}

export interface MatchEvent {
  minute: string;
  side: 'home' | 'away';
  kind: 'goal' | 'yellow' | 'red' | 'other';
  player: string;
}

export interface Member {
  id: number;
  name: string;
  number: number | null;
  country: number;
  role: 'gk' | 'df' | 'mf' | 'fw' | 'na';
}

export interface Lineup {
  formation: string;
  coach: string;
  coachId: number;
  starters: Member[];
  bench: Member[];
}

export interface StatLine {
  label: string;
  home: string;
  away: string;
  homeShare: number;
}

export interface MatchDetail {
  fixture: Fixture;
  venue: { id: number; name: string; city: string; capacity: number } | null;
  events: MatchEvent[];
  lineups: { home: Lineup; away: Lineup } | null;
  stats: StatLine[];
  forecast: { home: number; draw: number; away: number } | null;
}

export interface TableRow {
  rank: number;
  teamId: number;
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals: string;
  diff: number;
  points: number;
}

export interface NewsItem {
  id: number;
  title: string;
  summary: string;
  source: string;
  published: string;
  publishedAt: string | null;
  body: string;
  image: string | null;
  url: string | null;
}

export interface PlayerHit {
  id: number;
  name: string;
  team: string;
  teamId: number;
  position: string;
  role: string;
  country: number;
}

export interface PlayerProfile {
  id: number;
  name: string;
  team: string;
  teamId: number;
  position: string;
  role: string;
  number: number | string | null;
  countryId: number;
  country: string;
  age: number;
  birth: string;
  height: string;
  weight: string;
  foot: string;
  value: string;
  contract: string;
  stats: { label: string; value: string }[];
  trophies: { label: string; value: string }[];
  next: Fixture | null;
}

export interface Channel {
  id: string;
  name: string;
  logo: string;
  group: string;
  servers: number;
  expires: number;
}

export interface PlayServer {
  index: number;
  kind: 'hls' | 'ts' | 'file';
  name: string;
  url: string;
  relay: string;
}

export type ChangeType = 'feat' | 'fix' | 'perf' | 'refactor' | 'style';

export interface ChangeEntry {
  type: ChangeType;
  scope: string;
  text: string;
  ar?: string;
  hash: string;
  breaking?: boolean;
}

export interface Release {
  version: string;
  date: string;
  entries: ChangeEntry[];
}

export interface Entity {
  id: number;
  name: string;
  country: string;
  countryId: number;
  national: boolean;
}

export interface SearchResult {
  items: PlayerHit[];
  teams: Entity[];
  leagues: Entity[];
}

export interface TeamProfile {
  id: number;
  name: string;
  countryId: number;
  country: string;
  venue: { name: string; city: string; capacity: number } | null;
  standing: {
    rank: number;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    points: number;
  } | null;
  trophies: { label: string; value: string }[];
  news: NewsItem[];
  squad: {
    id: number;
    name: string;
    position: string;
    role: string;
    number: number | string | null;
    country: number;
  }[];
  groups: { name: string; rows: TableRow[] }[];
  games: Fixture[];
}

export interface LeagueData {
  id: number;
  name: string;
  rows: TableRow[];
  groups: { name: string; rows: TableRow[] }[];
  games: Fixture[];
}

export interface Transfer {
  id: number;
  athleteId: number;
  player: string;
  from: { id: number; name: string };
  to: { id: number; name: string };
  price: string;
  status: string;
  time: string;
  at: string | null;
}

export interface Highlight {
  id: string;
  gameId: number;
  title: string;
  league: string;
  home: { id: number; name: string };
  away: { id: number; name: string };
  videoId: string;
  thumb: string | null;
  time: string | null;
}
