import { useMemo, useState } from 'react';
import { Crest, Flag } from '../components/Crest';
import { MatchRow } from '../components/MatchRow';
import { StoryList } from '../components/NewsList';
import { Standings } from '../components/Standings';
import { Empty, Failed, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { endpoint, useResource } from '../lib/resource';
import { href } from '../lib/router';
import type { TeamProfile } from '../types';

type Tab = 'overview' | 'matches' | 'table' | 'squad' | 'news';

const ROLE_ORDER = ['gk', 'df', 'mf', 'fw', ''];

export function TeamPage({ id }: { id: string }) {
  const { lang, t } = useApp();
  const [tab, setTab] = useState<Tab>('overview');
  const { data, loading, failed, status, reload } = useResource<TeamProfile>(
    /^\d+$/.test(id) ? endpoint(`v1/team/${id}`, lang) : null,
  );

  const tabs = useMemo(() => {
    const list: { key: Tab; label: string }[] = [{ key: 'overview', label: t.team.overview }];
    if (data && data.games.length > 0) list.push({ key: 'matches', label: t.team.matches });
    if (data && data.groups.length > 0) list.push({ key: 'table', label: t.team.table });
    if (data && data.squad.length > 0) list.push({ key: 'squad', label: t.team.squad });
    if (data && data.news.length > 0) list.push({ key: 'news', label: t.team.news });
    return list;
  }, [data, t]);

  if (loading && !data) return <Loading />;
  if (failed && status !== 404) return <Failed onRetry={reload} status={status} />;
  if (!data) return <Empty text={t.team.missing} />;

  const active = tabs.some((item) => item.key === tab) ? tab : 'overview';
  const facts: { label: string; value: string }[] = [];
  if (data.venue?.name) {
    facts.push({
      label: t.team.venue,
      value: [data.venue.name, data.venue.city].filter(Boolean).join(', '),
    });
  }
  if (data.venue?.capacity) facts.push({ label: t.team.capacity, value: String(data.venue.capacity) });
  if (data.standing?.rank) {
    facts.push({ label: t.team.standing, value: `#${data.standing.rank}` });
    facts.push({ label: t.league.points, value: String(data.standing.points) });
    facts.push({
      label: `${t.league.won} / ${t.league.drawn} / ${t.league.lost}`,
      value: `${data.standing.won} / ${data.standing.drawn} / ${data.standing.lost}`,
    });
  }

  const finished = data.games.filter((game) => game.status === 'finished').reverse();
  const coming = data.games.filter((game) => game.status !== 'finished');
  const squadGroups = ROLE_ORDER.map((role) => ({
    role,
    players: data.squad.filter((player) => player.role === role),
  })).filter((group) => group.players.length > 0);

  return (
    <div className="page">
      <header className="profile-head hero">
        <span className="hero-crest">
          <Crest kind="team" id={data.id} name={data.name} size={96} source={256} />
        </span>
        <div className="profile-title">
          <h1 className="page-title">{data.name}</h1>
          <div className="profile-sub">
            {data.countryId ? <Flag id={data.countryId} size={18} /> : null}
            {data.country ? <span className="muted">{data.country}</span> : null}
          </div>
        </div>
      </header>
      <div className="filters feed-tabs">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            className="chip"
            aria-pressed={active === item.key}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {active === 'overview' ? (
        <>
          {facts.length > 0 ? (
            <dl className="facts-grid">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd dir="ltr">{fact.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {coming.length > 0 ? (
            <section className="block">
              <h3 className="group-title">{t.team.upcoming}</h3>
              <div className="fixture-list">
                {coming.slice(0, 3).map((game) => (
                  <MatchRow key={game.id} game={game} selected={false} />
                ))}
              </div>
            </section>
          ) : null}
          {data.trophies.length > 0 ? (
            <section className="block">
              <h3 className="group-title">{t.team.trophies}</h3>
              <dl className="facts-grid">
                {data.trophies.map((item, index) => (
                  <div key={`${item.label}-${index}`}>
                    <dt>{item.label}</dt>
                    <dd dir="ltr">{item.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
          {facts.length === 0 && coming.length === 0 && data.trophies.length === 0 ? (
            <Empty text={t.team.missing} />
          ) : null}
        </>
      ) : null}

      {active === 'matches' ? (
        <>
          {coming.length > 0 ? (
            <section className="block">
              <h3 className="group-title">{t.team.upcoming}</h3>
              <div className="fixture-list">
                {coming.map((game) => (
                  <MatchRow key={game.id} game={game} selected={false} />
                ))}
              </div>
            </section>
          ) : null}
          {finished.length > 0 ? (
            <section className="block">
              <h3 className="group-title">{t.team.results}</h3>
              <div className="fixture-list">
                {finished.map((game) => (
                  <MatchRow key={game.id} game={game} selected={false} />
                ))}
              </div>
            </section>
          ) : null}
          {coming.length + finished.length === 0 ? <Empty text={t.team.noMatches} /> : null}
        </>
      ) : null}

      {active === 'table' ? (
        <section className="block">
          {data.groups.map((group) => (
            <Standings
              key={group.name}
              name={data.groups.length > 1 ? group.name : ''}
              rows={group.rows}
            />
          ))}
        </section>
      ) : null}

      {active === 'squad' ? (
        <>
          {squadGroups.length === 0 ? <Empty text={t.team.noSquad} /> : null}
          {squadGroups.map((group) => (
            <section key={group.role || 'other'} className="block">
              <h3 className="group-title">
                {group.role === 'gk' || group.role === 'df' || group.role === 'mf' || group.role === 'fw'
                  ? t.players[group.role]
                  : t.players.people}
              </h3>
              <div className="squad-grid">
                {group.players.map((player) => (
                  <a key={player.id} className="player-row" href={href('players', String(player.id))}>
                    <Crest kind="player" id={player.id} name={player.name} size={44} source={160} />
                    <span className="player-row-text">
                      <strong>{player.name}</strong>
                      <small className="muted">{player.position}</small>
                    </span>
                    {player.number !== null && player.number !== '' ? (
                      <span className="pill" dir="ltr">
                        #{player.number}
                      </span>
                    ) : null}
                    {player.country ? <Flag id={player.country} size={18} /> : null}
                  </a>
                ))}
              </div>
            </section>
          ))}
        </>
      ) : null}

      {active === 'news' ? <StoryList items={data.news} lead={false} /> : null}
    </div>
  );
}
