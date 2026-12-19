import { useEffect, useState } from 'react';
import { Crest } from '../components/Crest';
import { VideoPlayer } from '../components/VideoPlayer';
import { Empty, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { useResource } from '../lib/resource';
import { useAuth } from '../lib/auth';
import { href } from '../lib/router';
import type { Channel } from '../types';

export function WatchPage() {
  const { t } = useApp();
  const { user, ready } = useAuth();
  const { data, loading } = useResource<Channel[]>(user ? '/api/v1/channels' : null);
  const [activeId, setActiveId] = useState('');

  useEffect(() => {
    if (data && data.length > 0 && !data.some((c) => c.id === activeId)) setActiveId(data[0].id);
  }, [data, activeId]);

  if (!ready || (user && loading && !data)) return <Loading />;
  if (!user) {
    return (
      <div className="page">
        <h1 className="page-title">{t.watch.title}</h1>
        <Empty text={t.auth.required} />
        <p style={{ textAlign: 'center' }}>
          <a className="btn btn-primary" href={href('account')}>
            {t.auth.signIn}
          </a>
        </p>
      </div>
    );
  }
  if (!data || data.length === 0) {
    return (
      <div className="page">
        <h1 className="page-title">{t.watch.title}</h1>
        <Empty text={t.watch.empty} hint={t.watch.emptyHint} />
      </div>
    );
  }

  const active = data.find((c) => c.id === activeId) || data[0];

  return (
    <div className="split-view">
      <nav className="index" aria-label={t.watch.title}>
        {data.map((channel) => (
          <button
            key={channel.id}
            type="button"
            className="index-item"
            aria-current={channel.id === active.id ? 'true' : undefined}
            onClick={() => setActiveId(channel.id)}
          >
            <Crest kind="team" id={0} name={channel.name} size={22} />
            <span>{channel.name}</span>
          </button>
        ))}
      </nav>
      <div className="record">
        <h2 className="record-title">
          {t.watch.playing}: {active.name}
        </h2>
        <VideoPlayer key={active.id} channel={active} />
      </div>
    </div>
  );
}
