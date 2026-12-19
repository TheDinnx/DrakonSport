import { Empty, Failed, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { endpoint, useResource } from '../lib/resource';
import type { NewsItem } from '../types';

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
          <li
            key={item.id}
            className="story"
            data-lead={index === 0 || undefined}
            data-plain={item.image ? undefined : true}
          >
            {item.image ? (
              <img src={`/api/m/raw/${item.image}`} alt="" loading="lazy" decoding="async" />
            ) : null}
            <div>
              <h2>{item.title}</h2>
              {item.summary ? <p>{item.summary}</p> : null}
              {item.source || item.published ? (
                <small className="muted">
                  {[item.source, item.published].filter(Boolean).join(' · ')}
                </small>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
