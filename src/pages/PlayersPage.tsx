import { useEffect, useMemo, useState } from 'react';
import { Crest } from '../components/Crest';
import { Icon } from '../components/Icon';
import { PlayerProfile } from '../components/PlayerProfile';
import { Empty, Failed, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { remember } from '../lib/players';
import { endpoint, useResource } from '../lib/resource';
import { go, href } from '../lib/router';
import type { PlayerHit } from '../types';

function useDebounced(value: string, delay: number): string {
  const [out, setOut] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setOut(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return out;
}

export function PlayersPage({ selected }: { selected: string }) {
  const { lang, t } = useApp();
  const [query, setQuery] = useState('');
  const term = useDebounced(query.trim(), 350);
  const url = useMemo(
    () => (term.length >= 2 ? endpoint('v1/players', lang, { q: term }) : null),
    [term, lang],
  );
  const { data, loading, failed, status, reload } = useResource<{ items: PlayerHit[] }>(url);

  useEffect(() => {
    if (data) remember(data.items);
  }, [data]);

  const id = Number(selected) || 0;
  const items = data?.items ?? [];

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
          {term.length < 2 ? <Empty text={t.players.hint} /> : null}
          {url && loading && !data ? <Loading /> : null}
          {url && failed ? <Failed onRetry={reload} status={status} /> : null}
          {url && data && items.length === 0 ? <Empty text={t.players.empty} /> : null}
          {items.map((hit) => (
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
              {hit.teamId ? <Crest kind="team" id={hit.teamId} name={hit.team} size={24} /> : null}
            </a>
          ))}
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
