import { useState } from 'react';
import { Empty, Failed, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { endpoint, useResource } from '../lib/resource';
import type { NewsItem } from '../types';

function Picture({ token }: { token: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <img
      src={`/api/m/raw/${token}`}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  );
}

function Story({ item, lead }: { item: NewsItem; lead: boolean }) {
  const body = (
    <>
      {item.image ? <Picture token={item.image} /> : null}
      <div className="story-body">
        <h2>{item.title}</h2>
        {item.summary ? <p>{item.summary}</p> : null}
        {item.source || item.published ? (
          <small className="muted">{[item.source, item.published].filter(Boolean).join(' · ')}</small>
        ) : null}
      </div>
    </>
  );
  return (
    <li className="story" data-lead={lead || undefined} data-plain={item.image ? undefined : true}>
      {item.url ? (
        <a className="story-link" href={item.url} target="_blank" rel="noopener noreferrer">
          {body}
        </a>
      ) : (
        <div className="story-link">{body}</div>
      )}
    </li>
  );
}

export function NewsPage() {
  const { lang, t } = useApp();
  const { data, loading, failed, status, reload } = useResource<{ items: NewsItem[] }>(
    endpoint('v1/news', lang),
    { poll: 300000 },
  );

  return (
    <div className="page">
      <h1 className="page-title">{t.news.title}</h1>
      {loading && !data ? <Loading /> : null}
      {failed ? <Failed onRetry={reload} status={status} /> : null}
      {data && data.items.length === 0 ? <Empty text={t.news.empty} /> : null}
      <ul className="feed">
        {data?.items.map((item, index) => (
          <Story key={item.id} item={item} lead={index === 0} />
        ))}
      </ul>
    </div>
  );
}
