import { useMemo, useState, type CSSProperties } from 'react';
import { useApp } from '../i18n';
import { endpoint, useResource } from '../lib/resource';
import { useCrestColor } from '../lib/color';
import { snapOf, toggleMatchFavorite, useFavorites } from '../lib/favorites';
import { clockText, COUNTDOWN_WINDOW, serverNow, useNow } from '../lib/clock';
import { countdown, formatLongDate, formatTime } from '../lib/format';
import type { Lineup, MatchDetail, MatchEvent, Member } from '../types';
import { Crest, Flag } from './Crest';
import { Icon } from './Icon';
import { PlayerSheet } from './PlayerProfile';
import { Empty, Failed, Loading } from './StatusView';

type Tab = 'overview' | 'lineups' | 'stats' | 'forecast';

interface Props {
  id: string;
  onClose: () => void;
}

export function MatchCenter({ id, onClose }: Props) {
  const { lang, settings, t } = useApp();
  const [tab, setTab] = useState<Tab>('overview');
  const [player, setPlayer] = useState<number | null>(null);
  const url = useMemo(() => endpoint(`v1/match/${id}`, lang), [id, lang]);
  const { data, loading, failed, status, reload } = useResource<MatchDetail>(url, {
    poll: 12000,
    enabled: settings.autoRefresh,
  });

  const favorites = useFavorites();
  const homeTint = useCrestColor(data?.fixture.home.id ?? 0);
  const awayTint = useCrestColor(data?.fixture.away.id ?? 0);
  const startMs = data?.fixture.start ? Date.parse(data.fixture.start) : 0;
  const nearStart =
    data?.fixture.status === 'scheduled' &&
    startMs > 0 &&
    startMs - serverNow() <= COUNTDOWN_WINDOW + 60000 &&
    startMs - serverNow() > -600000;
  const now = useNow(Boolean(nearStart));

  if (loading && !data) return <Panel onClose={onClose} body={<Loading />} />;
  if (!data) return <Panel onClose={onClose} body={<Failed onRetry={reload} status={status} />} />;
  if (failed) return <Panel onClose={onClose} body={<Failed onRetry={reload} status={status} />} />;

  const { fixture } = data;
  const live = fixture.status === 'live';
  const scored = fixture.status !== 'scheduled';
  const allTabs: { key: Tab; label: string }[] = [
    { key: 'overview', label: t.match.overview },
    { key: 'lineups', label: t.match.lineups },
    { key: 'stats', label: t.match.stats },
    { key: 'forecast', label: t.match.forecast },
  ];
  const tabs = allTabs.filter((item) => item.key !== 'lineups' || fixture.sport === 1 || Boolean(data.lineups));

  const remaining = startMs - now;
  const ticking = Boolean(nearStart) && remaining > 0 && remaining <= COUNTDOWN_WINDOW;
  const justStarted = Boolean(nearStart) && remaining <= 0;
  const left = ticking ? clockText(remaining) : justStarted ? t.scores.started : countdown(fixture.start, now, lang);
  const tints = {
    '--home-tint': homeTint ?? undefined,
    '--away-tint': awayTint ?? undefined,
  } as CSSProperties;

  const header = (
    <header className="mc-head" style={tints}>
      <div className="mc-league">
        <Crest kind="league" id={fixture.leagueId} name={fixture.league} size={18} />
        <span>{fixture.league}</span>
        <button
          type="button"
          className="star star-inline"
          aria-pressed={favorites.matches.some((item) => item.id === fixture.id)}
          aria-label={
            favorites.matches.some((item) => item.id === fixture.id) ? t.fav.remove : t.fav.add
          }
          onClick={() => toggleMatchFavorite(snapOf(fixture))}
        >
          <Icon name="star" size={18} />
        </button>
      </div>
      <div className="mc-score">
        <TeamBlock id={fixture.home.id} name={fixture.home.name} />
        <div className="mc-result">
          {scored ? (
            <>
              <strong dir="ltr">{`${fixture.home.score ?? 0} - ${fixture.away.score ?? 0}`}</strong>
              <span data-live={live} dir={live ? 'ltr' : undefined}>
                {live ? fixture.clock : t.scores.fullTime}
              </span>
            </>
          ) : (
            <>
              <span>{formatLongDate(fixture.start, lang)}</span>
              <strong dir={ticking ? 'ltr' : undefined} data-ticking={ticking || undefined}>
                {left ?? formatTime(fixture.start, lang, settings.clock)}
              </strong>
              {left ? (
                <span dir="ltr">{formatTime(fixture.start, lang, settings.clock)}</span>
              ) : null}
            </>
          )}
        </div>
        <TeamBlock id={fixture.away.id} name={fixture.away.name} />
      </div>
      {fixture.channels.length > 0 ? (
        <div className="mc-tv">
          <span className="muted">{t.scores.channels}</span>
          {fixture.channels.map((channel) => (
            <span key={channel.id} className="mc-channel">
              <Crest kind="broadcaster" id={channel.id} name={channel.name} size={22} />
              {channel.name}
            </span>
          ))}
        </div>
      ) : null}
      <nav className="tabs" role="tablist" aria-label={t.nav.scores}>
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className="tab"
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </header>
  );

  return (
    <Panel
      onClose={onClose}
      head={header}
      body={
        <div className="mc-body" role="tabpanel">
          {tab === 'overview' ? <Overview data={data} /> : null}
          {tab === 'lineups' ? <Lineups data={data} onPlayer={setPlayer} /> : null}
          {tab === 'stats' ? <Stats data={data} /> : null}
          {tab === 'forecast' ? <Forecast data={data} /> : null}
          {player ? <PlayerSheet id={player} onClose={() => setPlayer(null)} /> : null}
        </div>
      }
    />
  );
}

function Panel({
  onClose,
  head,
  body,
}: {
  onClose: () => void;
  head?: React.ReactNode;
  body: React.ReactNode;
}) {
  const { t } = useApp();
  return (
    <section className="center" aria-label={t.match.overview}>
      <button type="button" className="center-close" onClick={onClose} aria-label={t.match.close}>
        <Icon name="close" />
      </button>
      {head}
      {body}
    </section>
  );
}

function TeamBlock({ id, name }: { id: number; name: string }) {
  return (
    <div className="mc-team">
      <Crest kind="team" id={id} name={name} size={56} />
      <span>{name}</span>
    </div>
  );
}

const glyph = (kind: MatchEvent['kind']): string =>
  kind === 'goal' ? 'goal' : kind === 'yellow' ? 'yellow' : kind === 'red' ? 'red' : 'other';

function Overview({ data }: { data: MatchDetail }) {
  const { t, lang } = useApp();
  const { events, venue, fixture } = data;
  return (
    <>
      {events.length === 0 ? (
        <Empty text={t.match.noEvents} />
      ) : (
        <ol className="timeline">
          {events.map((event, index) => (
            <li key={index} className="event" data-side={event.side}>
              <span className="event-minute" dir="ltr">
                {event.minute}
              </span>
              <span
                className="event-mark"
                data-kind={glyph(event.kind)}
                title={t.match[event.kind]}
              />
              <span className="event-body">
                <strong>{event.player || t.match[event.kind]}</strong>
                <small className="muted">
                  {[t.match[event.kind], event.side === 'away' ? fixture.away.name : fixture.home.name]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </span>
            </li>
          ))}
        </ol>
      )}
      {venue && venue.name ? (
        <dl className="facts">
          <div>
            <dt>{t.match.venue}</dt>
            <dd>{[venue.name, venue.city].filter(Boolean).join(', ')}</dd>
          </div>
          {venue.capacity ? (
            <div>
              <dt>{t.match.capacity}</dt>
              <dd>{venue.capacity.toLocaleString(lang === 'ar' ? 'ar-IQ-u-nu-latn' : 'en-GB')}</dd>
            </div>
          ) : null}
          <div>
            <dt>{t.scores.kickoff}</dt>
            <dd>{formatLongDate(fixture.start, lang)}</dd>
          </div>
        </dl>
      ) : null}
    </>
  );
}

const FIELD_ROLES: Member['role'][] = ['df', 'mf', 'fw', 'na'];

const pitchRows = (lineup: Lineup): Member[][] => {
  const keepers = lineup.starters.filter((p) => p.role === 'gk');
  const field = lineup.starters.filter((p) => p.role !== 'gk');
  const shape = lineup.formation
    .split('-')
    .map((part) => Number(part))
    .filter((count) => Number.isInteger(count) && count > 0);
  const total = shape.reduce((sum, count) => sum + count, 0);
  const rows: Member[][] = [];
  if (keepers.length > 0) rows.push(keepers.slice(0, 1));
  if (total === field.length && shape.length > 0) {
    let cursor = 0;
    for (const count of shape) {
      rows.push(field.slice(cursor, cursor + count));
      cursor += count;
    }
    return rows;
  }
  for (const role of FIELD_ROLES) {
    const group = field.filter((p) => p.role === role);
    if (group.length > 0) rows.push(group);
  }
  return rows;
};

const shortName = (name: string): string => {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(' ') : name;
};

function Spot({ player, onPlayer }: { player: Member; onPlayer: (id: number) => void }) {
  return (
    <button
      type="button"
      className="spot"
      disabled={!player.id}
      onClick={() => onPlayer(player.id)}
    >
      <span className="spot-photo">
        <Crest kind="player" id={player.id} name={player.name} size={46} source={160} />
        {player.country ? (
          <span className="spot-flag">
            <Flag id={player.country} size={16} />
          </span>
        ) : null}
        {player.number !== null && player.number !== undefined ? (
          <span className="spot-number" dir="ltr">
            {player.number}
          </span>
        ) : null}
      </span>
      <span className="spot-name">{shortName(player.name)}</span>
    </button>
  );
}

function Side({
  lineup,
  name,
  onPlayer,
}: {
  lineup: Lineup;
  name: string;
  onPlayer: (id: number) => void;
}) {
  const { t } = useApp();
  const rows = pitchRows(lineup);
  return (
    <div className="lineup-side">
      <h3>
        {name}
        {lineup.formation ? (
          <span className="muted" dir="ltr">
            {' '}
            {lineup.formation}
          </span>
        ) : null}
      </h3>
      {lineup.coach ? (
        <div className="coach">
          <Crest kind="player" id={lineup.coachId} name={lineup.coach} size={44} />
          <div>
            <small className="muted">{t.match.coach}</small>
            <strong>{lineup.coach}</strong>
          </div>
        </div>
      ) : null}
      {rows.length > 0 ? (
        <div className="pitch">
          <i className="pitch-box" data-end="near" />
          <i className="pitch-box" data-end="far" />
          {rows.map((row, index) => (
            <div key={index} className="pitch-row">
              {row.map((p, i) => (
                <Spot key={`${p.id}-${i}`} player={p} onPlayer={onPlayer} />
              ))}
            </div>
          ))}
        </div>
      ) : null}
      {lineup.bench.length > 0 ? (
        <div>
          <h4>{t.match.bench}</h4>
          <div className="bench-list">
            {lineup.bench.map((p, i) => (
              <button
                key={`${p.id}-${i}`}
                type="button"
                className="bench-row"
                disabled={!p.id}
                onClick={() => onPlayer(p.id)}
              >
                <Crest kind="player" id={p.id} name={p.name} size={34} source={120} />
                <span className="shirt">{p.number ?? ''}</span>
                <span>{p.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Lineups({ data, onPlayer }: { data: MatchDetail; onPlayer: (id: number) => void }) {
  const { t } = useApp();
  if (!data.lineups) return <Empty text={t.match.noLineups} />;
  return (
    <div className="lineups">
      <Side lineup={data.lineups.home} name={data.fixture.home.name} onPlayer={onPlayer} />
      <Side lineup={data.lineups.away} name={data.fixture.away.name} onPlayer={onPlayer} />
    </div>
  );
}

function Stats({ data }: { data: MatchDetail }) {
  const { t } = useApp();
  if (data.stats.length === 0) return <Empty text={t.match.noStats} />;
  return (
    <ul className="match-stats">
      {data.stats.map((stat, i) => (
        <li key={`${stat.label}-${i}`}>
          <div className="stat-line">
            <span dir="ltr">{stat.home}</span>
            <span className="muted">{stat.label}</span>
            <span dir="ltr">{stat.away}</span>
          </div>
          <div className="bar" dir="ltr">
            <i style={{ width: `${Math.round(stat.homeShare * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Forecast({ data }: { data: MatchDetail }) {
  const { t } = useApp();
  const f = data.forecast;
  if (!f) return <Empty text={t.match.noForecast} />;
  const parts = [
    { label: t.match.homeWin, value: f.home, tone: 'home' },
    { label: t.match.draw, value: f.draw, tone: 'draw' },
    { label: t.match.awayWin, value: f.away, tone: 'away' },
  ].filter((item) => item.tone !== 'draw' || data.fixture.sport === 1 || item.value > 0);
  return (
    <div className="forecast">
      <div className="split" dir="ltr">
        {parts.map((p) => (
          <i key={p.tone} data-tone={p.tone} style={{ flexGrow: Math.max(p.value, 1) }} />
        ))}
      </div>
      <ul>
        {parts.map((p) => (
          <li key={p.tone}>
            <span>{p.label}</span>
            <strong dir="ltr">{p.value}%</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
