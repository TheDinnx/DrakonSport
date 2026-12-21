import { useEffect, useMemo, useState } from 'react';
import { Crest, Flag } from '../components/Crest';
import { Icon } from '../components/Icon';
import { PlayerProfile } from '../components/PlayerProfile';
import { Empty, Failed, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { remember } from '../lib/players';
import { endpoint, useResource } from '../lib/resource';
import { go, href } from '../lib/router';
import type { Entity, SearchResult } from '../types';

function useDebounced(value: string, delay: number): string {
  const [out, setOut] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setOut(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return out;
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="players-group">
      <h3 className="group-title">{title}</h3>
      {children}
    </div>
  );
}

function TeamRow({ entity }: { entity: Entity }) {
  return (
    <a className="player-row" href={href('team', String(entity.id))}>
      <Crest kind="team" id={entity.id} name={entity.name} size={40} />
      <span className="player-row-text">
        <strong>{entity.name}</strong>
        {entity.country ? <small className="muted">{entity.country}</small> : null}
      </span>
      {entity.countryId ? <Flag id={entity.countryId} size={20} /> : null}
    </a>
  );
}

function LeagueRow({ entity }: { entity: Entity }) {
  return (
    <a className="player-row" href={href('league', String(entity.id))}>
      <Crest kind="league" id={entity.id} name={entity.name} size={40} />
      <span className="player-row-text">
        <strong>{entity.name}</strong>
        {entity.country ? <small className="muted">{entity.country}</small> : null}
      </span>
    </a>
  );
}

function Suggestions() {
  const { lang, t } = useApp();
  const { data, loading, failed, status, reload } = useResource<{
    leagues: Entity[];
    teams: Entity[];
  }>(endpoint('v1/onboarding', lang));
  if (loading && !data) return <Loading />;
  if (failed) return <Failed onRetry={reload} status={status} />;
  if (!data) return <Empty text={t.players.hint} />;
  return (
    <>
      {data.leagues.length > 0 ? (
        <Group title={t.players.popularLeagues}>
          {data.leagues.map((entity) => (
            <LeagueRow key={entity.id} entity={entity} />
          ))}
        </Group>
      ) : null}
      {data.teams.length > 0 ? (
        <Group title={t.players.suggestedTeams}>
          {data.teams.map((entity) => (
            <TeamRow key={entity.id} entity={entity} />
          ))}
        </Group>
      ) : null}
    </>
  );
}

export function PlayersPage({ selected }: { selected: string }) {
  const { lang, t } = useApp();
  const [query, setQuery] = useState('');
  const term = useDebounced(query.trim(), 350);
  const url = useMemo(
    () => (term.length >= 2 ? endpoint('v1/players', lang, { q: term }) : null),
    [term, lang],
  );
  const { data, loading, failed, status, reload } = useResource<SearchResult>(url);

  useEffect(() => {
    if (data) remember(data.items);
  }, [data]);

  const id = Number(selected) || 0;
  const empty = data && data.items.length + data.teams.length + data.leagues.length === 0;

  return (
    <div className="players" data-open={id ? 'true' : 'false'}>
      <section className="players-list">
        <label className="search players-search">
          <Icon name="search" size={18} />
          <input
            type="search"
            value={query}
            placeholder={t.players.search}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div className="players-results">
          {term.length < 2 ? <Suggestions /> : null}
          {url && loading && !data ? <Loading /> : null}
          {url && failed ? <Failed onRetry={reload} status={status} /> : null}
          {url && empty ? <Empty text={t.players.empty} /> : null}
          {data && data.items.length > 0 ? (
            <Group title={t.players.people}>
              {data.items.map((hit) => (
                <a
                  key={hit.id}
                  className="player-row"
                  href={href('players', String(hit.id))}
                  aria-current={hit.id === id ? 'true' : undefined}
                >
                  <Crest kind="player" id={hit.id} name={hit.name} size={48} source={200} />
                  <span className="player-row-text">
                    <strong>{hit.name}</strong>
                    <small className="muted">
                      {[hit.team, hit.position].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                  {hit.teamId ? (
                    <Crest kind="team" id={hit.teamId} name={hit.team} size={24} />
                  ) : null}
                </a>
              ))}
            </Group>
          ) : null}
          {data && data.teams.length > 0 ? (
            <Group title={t.players.teams}>
              {data.teams.map((entity) => (
                <TeamRow key={entity.id} entity={entity} />
              ))}
            </Group>
          ) : null}
          {data && data.leagues.length > 0 ? (
            <Group title={t.players.leagues}>
              {data.leagues.map((entity) => (
                <LeagueRow key={entity.id} entity={entity} />
              ))}
            </Group>
          ) : null}
        </div>
      </section>
      <section className="players-detail">
        {id ? (
          <>
            <button type="button" className="players-back" onClick={() => go('players')}>
              <Icon name="back" size={18} />
              <span>{t.players.back}</span>
            </button>
            <PlayerProfile key={`${id}-${lang}`} id={id} />
          </>
        ) : (
          <Empty text={t.players.pick} />
        )}
      </section>
    </div>
  );
}
