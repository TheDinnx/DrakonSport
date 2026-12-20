import { useEffect, useMemo, useState } from 'react';
import { Crest } from '../components/Crest';
import { Icon } from '../components/Icon';
import { MatchCenter } from '../components/MatchCenter';
import { MatchRow } from '../components/MatchRow';
import { Empty, Failed, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { endpoint, useResource } from '../lib/resource';
import { dayKey, dayNumber, localDayOf, shiftDay, weekdayShort } from '../lib/format';
import { go } from '../lib/router';
import { useFavorites } from '../lib/favorites';
import { readSport, saveSport, SPORTS } from '../lib/sports';
import type { Feed, Fixture } from '../types';

type Filter = 'all' | 'live' | 'finished' | 'scheduled' | 'tv' | 'fav';

interface Props {
  selected: string;
}

const SPAN = [-3, -2, -1, 0, 1, 2, 3];

export function ScoresPage({ selected }: Props) {
  const { lang, settings, t } = useApp();
  const [offset, setOffset] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [daysOpen, setDaysOpen] = useState(false);
  const [sport, setSport] = useState(readSport);
  const favorites = useFavorites();

  const today = useMemo(() => new Date(), []);
  const date = shiftDay(today, offset);
  const key = dayKey(date);
  const url = useMemo(() => endpoint('v1/feed', lang, { day: key, sport }), [lang, key, sport]);
  const { data, loading, failed, status, reload } = useResource<Feed>(url, {
    poll: 15000,
    enabled: settings.autoRefresh && offset === 0,
  });

  useEffect(() => {
    const refresh = () => {
      window.setTimeout(reload, 1500);
      window.setTimeout(reload, 8000);
      window.setTimeout(reload, 20000);
    };
    window.addEventListener('drakon:kickoff', refresh);
    return () => window.removeEventListener('drakon:kickoff', refresh);
  }, [reload]);

  useEffect(() => {
    document.body.dataset.sheet = selected ? 'open' : 'closed';
    return () => {
      delete document.body.dataset.sheet;
    };
  }, [selected]);

  const games = useMemo(() => {
    const list = data?.games ?? [];
    const sameDay = list.filter((g) => !g.start || localDayOf(g.start) === key);
    return sameDay.length > 0 ? sameDay : list;
  }, [data, key]);

  const dayLabel = useMemo(() => {
    if (offset === 0) return t.scores.today;
    if (offset === -1) return t.scores.yesterday;
    if (offset === 1) return t.scores.tomorrow;
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en-GB', { weekday: 'long' }).format(date);
  }, [offset, date, lang, t]);

  const dayFull = useMemo(
    () =>
      new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en-GB', {
        day: 'numeric',
        month: 'long',
      }).format(date),
    [date, lang],
  );

  const pickDay = (step: number) => {
    setOffset(step);
    setDaysOpen(false);
  };

  const liveCount = games.filter((g) => g.status === 'live').length;
  const tvCount = games.filter((g) => g.channels.length > 0).length;

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = games.filter((g) => {
      if (filter === 'tv' && g.channels.length === 0) return false;
      if (filter === 'fav' && !favorites.matches.some((item) => item.id === g.id)) return false;
      if (filter !== 'all' && filter !== 'tv' && filter !== 'fav' && g.status !== filter) return false;
      if (!needle) return true;
      return [g.home.name, g.away.name, g.league].some((s) => s.toLowerCase().includes(needle));
    });
    const map = new Map<number, { league: string; id: number; items: Fixture[] }>();
    for (const game of filtered) {
      const entry = map.get(game.leagueId) || { league: game.league, id: game.leagueId, items: [] };
      entry.items.push(game);
      map.set(game.leagueId, entry);
    }
    const out = [...map.values()];
    for (const group of out) {
      group.items.sort((a, b) => (a.start || '').localeCompare(b.start || ''));
    }
    out.sort((a, b) => {
      const al = a.items.some((g) => g.status === 'live') ? 0 : 1;
      const bl = b.items.some((g) => g.status === 'live') ? 0 : 1;
      return al - bl;
    });
    return out;
  }, [games, filter, query, favorites]);

  const filters: { key: Filter; label: string; count?: number }[] = [
    { key: 'all', label: t.scores.all },
    { key: 'live', label: t.scores.live, count: liveCount },
    { key: 'finished', label: t.scores.finished },
    { key: 'scheduled', label: t.scores.upcoming },
    { key: 'tv', label: t.scores.tv, count: tvCount },
    { key: 'fav', label: t.fav.title, count: games.filter((g) => favorites.matches.some((item) => item.id === g.id)).length },
  ];

  return (
    <div className="scores" data-has-match={Boolean(selected)}>
      <div className="list-pane">
        <div className="tools">
          <div className="datebar">
            <button
              type="button"
              className="step"
              aria-label={t.scores.yesterday}
              disabled={offset <= SPAN[0]}
              onClick={() => setOffset(offset - 1)}
            >
              <span className="flip">
                <Icon name="back" size={18} />
              </span>
            </button>
            <button
              type="button"
              className="date-toggle"
              aria-expanded={daysOpen}
              aria-controls="day-panel"
              onClick={() => setDaysOpen((open) => !open)}
            >
              <Icon name="calendar" size={20} />
              <span className="date-text">
                <strong>{dayLabel}</strong>
                <small>{dayFull}</small>
              </span>
              <span className="date-chevron" data-open={daysOpen}>
                <Icon name="chevron" size={18} />
              </span>
            </button>
            <button
              type="button"
              className="step"
              aria-label={t.scores.tomorrow}
              disabled={offset >= SPAN[SPAN.length - 1]}
              onClick={() => setOffset(offset + 1)}
            >
              <span className="flip">
                <Icon name="forward" size={18} />
              </span>
            </button>
          </div>
          <div className="day-panel" id="day-panel" data-open={daysOpen}>
            <div className="days" role="tablist" aria-label={t.scores.pickDate}>
              {SPAN.map((step) => {
                const d = shiftDay(today, step);
                return (
                  <button
                    key={step}
                    type="button"
                    role="tab"
                    className="day"
                    tabIndex={daysOpen ? 0 : -1}
                    aria-selected={step === offset}
                    onClick={() => pickDay(step)}
                  >
                    <span>{step === 0 ? t.scores.today : weekdayShort(d, lang)}</span>
                    <small>{dayNumber(d, lang)}</small>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="filters sports" role="tablist" aria-label={t.scores.sport}>
            {SPORTS.map((item) => (
              <button
                key={item.param}
                type="button"
                role="tab"
                className="chip"
                aria-selected={sport === item.param}
                aria-pressed={sport === item.param}
                onClick={() => {
                  setSport(item.param);
                  saveSport(item.param);
                }}
              >
                {t.scores.sports[item.key as keyof typeof t.scores.sports]}
              </button>
            ))}
          </div>
          <div className="filters">
            {filters.map((item) => (
              <button
                key={item.key}
                type="button"
                className="chip"
                aria-pressed={filter === item.key}
                onClick={() => setFilter(item.key)}
              >
                {item.label}
                {item.count ? <em>{item.count}</em> : null}
              </button>
            ))}
          </div>
          <label className="search">
            <Icon name="search" size={18} />
            <input
              type="search"
              value={query}
              placeholder={t.scores.search}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>

        <div className="list">
          {loading && !data ? <Loading /> : null}
          {failed ? <Failed onRetry={reload} status={status} /> : null}
          {!loading && !failed && data && groups.length === 0 ? (
            <Empty text={games.length === 0 ? t.scores.emptyDay : t.scores.empty} />
          ) : null}
          {groups.map((group) => (
            <section key={group.id} className="group">
              <h2>
                <Crest kind="league" id={group.id} name={group.league} size={22} />
                <span>{group.league}</span>
                <em>{group.items.length}</em>
              </h2>
              {group.items.map((game) => (
                <MatchRow key={game.id} game={game} selected={String(game.id) === selected} />
              ))}
            </section>
          ))}
        </div>
      </div>

      <div className="detail-pane">
        {selected ? (
          <MatchCenter key={selected} id={selected} onClose={() => go('scores')} />
        ) : (
          <div className="placeholder">
            <Empty text={t.scores.pick} />
          </div>
        )}
      </div>
    </div>
  );
}
