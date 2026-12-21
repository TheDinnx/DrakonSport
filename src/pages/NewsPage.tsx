import { useState } from 'react';
import { Crest } from '../components/Crest';
import { StoryList } from '../components/NewsList';
import { Empty, Failed, Loading } from '../components/StatusView';
import { clearFavorites, useFavorites } from '../lib/favorites';
import { useApp } from '../i18n';
import { formatDate, formatStamp } from '../lib/format';
import { endpoint, useResource } from '../lib/resource';
import { href } from '../lib/router';
import type { Highlight, NewsItem, Transfer } from '../types';

type Tab = 'news' | 'buzz' | 'transfers' | 'highlights' | 'saved';

const TABS: Tab[] = ['news', 'buzz', 'transfers', 'highlights', 'saved'];

function Articles({ path }: { path: string }) {
  const { lang, t } = useApp();
  const { data, loading, failed, status, reload } = useResource<{ items: NewsItem[] }>(
    endpoint(path, lang),
    { poll: 300000 },
  );
  if (loading && !data) return <Loading />;
  if (failed) return <Failed onRetry={reload} status={status} />;
  if (!data || data.items.length === 0) return <Empty text={t.news.empty} />;
  return <StoryList items={data.items} />;
}

function Saved() {
  const { t } = useApp();
  const { news } = useFavorites();
  if (news.length === 0) return <Empty text={t.fav.noNews} />;
  return (
    <>
      <button type="button" className="btn saved-clear" onClick={() => clearFavorites('news')}>
        {t.fav.clear}
      </button>
      <StoryList items={news} lead={false} />
    </>
  );
}

function Transfers() {
  const { lang, settings, t } = useApp();
  const { data, loading, failed, status, reload } = useResource<{ items: Transfer[] }>(
    endpoint('v1/transfers', lang),
    { poll: 300000 },
  );
  if (loading && !data) return <Loading />;
  if (failed) return <Failed onRetry={reload} status={status} />;
  if (!data || data.items.length === 0) return <Empty text={t.feed.empty} />;
  return (
    <ul className="rows">
      {data.items.map((item, index) => (
        <li key={`${item.id}-${index}`} className="transfer">
          <a
            className="transfer-player"
            href={item.athleteId ? href('players', String(item.athleteId)) : undefined}
          >
            <Crest kind="player" id={item.athleteId} name={item.player} size={46} source={160} />
            <span>
              <strong>{item.player}</strong>
              <small className="muted">{[item.status, formatStamp(item.at, lang, settings.clock) || item.time].filter(Boolean).join(' · ')}</small>
            </span>
          </a>
          <span className="transfer-flow">
            {item.from.id ? <Crest kind="team" id={item.from.id} name={item.from.name} size={26} /> : null}
            <span className="muted">{t.feed.to}</span>
            {item.to.id ? <Crest kind="team" id={item.to.id} name={item.to.name} size={26} /> : null}
          </span>
          {item.price ? <span className="pill">{item.price}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function Clip({ item }: { item: Highlight }) {
  const { lang, t } = useApp();
  const [playing, setPlaying] = useState(false);
  return (
    <li className="clip">
      {playing ? (
        <iframe
          title={item.title}
          src={`https://www.youtube.com/embed/${item.videoId}?autoplay=1&rel=0`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      ) : (
        <button type="button" className="clip-cover" onClick={() => setPlaying(true)}>
          {item.thumb ? (
            <img src={`/api/m/raw/${item.thumb}`} alt="" loading="lazy" decoding="async" />
          ) : null}
          <span className="clip-play" aria-label={t.feed.play}>
            ▶
          </span>
        </button>
      )}
      <div className="clip-info">
        <strong>{item.title}</strong>
        <small className="muted">
          {[item.league, item.time ? formatDate(item.time.slice(0, 10), lang) : ''].filter(Boolean).join(' · ')}
        </small>
      </div>
    </li>
  );
}

function Highlights() {
  const { lang, t } = useApp();
  const { data, loading, failed, status, reload } = useResource<{ items: Highlight[] }>(
    endpoint('v1/highlights', lang),
    { poll: 600000 },
  );
  if (loading && !data) return <Loading />;
  if (failed) return <Failed onRetry={reload} status={status} />;
  if (!data || data.items.length === 0) return <Empty text={t.feed.empty} />;
  return (
    <ul className="clips">
      {data.items.map((item) => (
        <Clip key={item.id} item={item} />
      ))}
    </ul>
  );
}

export function NewsPage() {
  const { t } = useApp();
  const [tab, setTab] = useState<Tab>('news');
  return (
    <div className="page">
      <h1 className="page-title">{t.news.title}</h1>
      <div className="filters feed-tabs">
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            className="chip"
            aria-pressed={tab === name}
            onClick={() => setTab(name)}
          >
            {name === 'saved' ? `★ ${t.fav.title}` : t.feed[name]}
          </button>
        ))}
      </div>
      {tab === 'saved' ? <Saved /> : null}
      {tab === 'news' ? <Articles path="v1/news" /> : null}
      {tab === 'buzz' ? <Articles path="v1/boom" /> : null}
      {tab === 'transfers' ? <Transfers /> : null}
      {tab === 'highlights' ? <Highlights /> : null}
    </div>
  );
}
