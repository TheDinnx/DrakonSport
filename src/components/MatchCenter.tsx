import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useApp } from '../i18n';
import { endpoint, useResource } from '../lib/resource';
import { useCrestColor } from '../lib/color';
import { countdown, formatLongDate, formatTime } from '../lib/format';
import type { Lineup, MatchDetail, MatchEvent, Member } from '../types';
import { Crest } from './Crest';
import { Icon } from './Icon';
import { Empty, Failed, Loading } from './StatusView';

type Tab = 'overview' | 'lineups' | 'stats' | 'forecast';

interface Props {
  id: string;
  onClose: () => void;
}

export function MatchCenter({ id, onClose }: Props) {
  const { lang, settings, t } = useApp();
  const [tab, setTab] = useState<Tab>('overview');
  const url = useMemo(() => endpoint(`v1/match/${id}`, lang), [id, lang]);
  const { data, loading, failed, status, reload } = useResource<MatchDetail>(url, {
    poll: 12000,
    enabled: settings.autoRefresh,
  });

  const homeTint = useCrestColor(data?.fixture.home.id ?? 0);
  const awayTint = useCrestColor(data?.fixture.away.id ?? 0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  if (loading && !data) return <Panel onClose={onClose} body={<Loading />} />;
  if (!data) return <Panel onClose={onClose} body={<Failed onRetry={reload} status={status} />} />;
  if (failed) return <Panel onClose={onClose} body={<Failed onRetry={reload} status={status} />} />;

  const { fixture } = data;
  const live = fixture.status === 'live';
  const scored = fixture.status !== 'scheduled';
  const tabs: { key: Tab; label: string }[] = [
    { key: 'overview', label: t.match.overview },
    { key: 'lineups', label: t.match.lineups },
    { key: 'stats', label: t.match.stats },
    { key: 'forecast', label: t.match.forecast },
  ];

  const left = countdown(fixture.start, now, lang);
  const tints = {
    '--home-tint': homeTint ?? undefined,
    '--away-tint': awayTint ?? undefined,
  } as CSSProperties;

  const header = (
    <header className="mc-head" style={tints}>
      <div className="mc-league">
        <Crest kind="league" id={fixture.leagueId} name={fixture.league} size={18} />
        <span>{fixture.league}</span>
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
              <strong>{left ?? formatTime(fixture.start, lang, settings.clock)}</strong>
              {left ? (
                <span dir="ltr">{formatTime(fixture.start, lang, settings.clock)}</span>
              ) : null}
            </>
          )}
        </div>
        <TeamBlock id={fixture.away.id} name={fixture.away.name} />
      </div>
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
          {tab === 'lineups' ? <Lineups data={data} /> : null}
          {tab === 'stats' ? <Stats data={data} /> : null}
          {tab === 'forecast' ? <Forecast data={data} /> : null}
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
              <span className="event-player">{event.player || t.match[event.kind]}</span>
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

const ROLES: Member['role'][] = ['gk', 'df', 'mf', 'fw', 'na'];

function Side({ lineup, name }: { lineup: Lineup; name: string }) {
  const { t } = useApp();
  return (
    <div className="lineup-side">
      <h3>
        {name}
        {lineup.formation ? <span className="muted"> {lineup.formation}</span> : null}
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
      {ROLES.map((role) => {
        const group = lineup.starters.filter((p) => p.role === role);
        if (group.length === 0) return null;
        return (
          <div key={role}>
            <h4>{t.match[role]}</h4>
            <ul className="roster">
              {group.map((p, i) => (
                <li key={`${p.id}-${i}`}>
                  <span className="shirt">{p.number ?? ''}</span>
                  <span>{p.name}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {lineup.bench.length > 0 ? (
        <div>
          <h4>{t.match.bench}</h4>
          <ul className="roster roster-bench">
            {lineup.bench.map((p, i) => (
              <li key={`${p.id}-${i}`}>
                <span className="shirt">{p.number ?? ''}</span>
                <span>{p.name}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function Lineups({ data }: { data: MatchDetail }) {
  const { t } = useApp();
  if (!data.lineups) return <Empty text={t.match.noLineups} />;
  return (
    <div className="lineups">
      <Side lineup={data.lineups.home} name={data.fixture.home.name} />
      <Side lineup={data.lineups.away} name={data.fixture.away.name} />
    </div>
  );
}

function Stats({ data }: { data: MatchDetail }) {
  const { t } = useApp();
  if (data.stats.length === 0) return <Empty text={t.match.noStats} />;
  return (
    <ul className="stats">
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
  ];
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
