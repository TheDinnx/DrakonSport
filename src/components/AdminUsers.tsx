import { useCallback, useEffect, useMemo, useState } from 'react';
import { GithubMark, GoogleMark } from './Icon';
import { Empty, Loading } from './StatusView';
import { useApp } from '../i18n';

interface UserRow {
  id: string;
  email: string;
  name: string;
  provider: 'email' | 'github' | 'google';
  verified: boolean;
  created: number;
  lastLogin: number;
}

interface Payload {
  total: number;
  byProvider: Record<string, number>;
  signedIn: number;
  users: UserRow[];
}

type Filter = 'all' | 'email' | 'github' | 'google';

const FILTERS: Filter[] = ['all', 'email', 'github', 'google'];

const stamp = (seconds: number, lang: string): string =>
  seconds > 0
    ? new Date(seconds * 1000).toLocaleString(lang === 'ar' ? 'ar-IQ' : 'en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '-';

function ProviderMark({ provider }: { provider: UserRow['provider'] }) {
  if (provider === 'github') return <GithubMark size={16} />;
  if (provider === 'google') return <GoogleMark size={16} />;
  return <span aria-hidden="true">@</span>;
}

export function AdminUsers() {
  const { t, lang } = useApp();
  const [data, setData] = useState<Payload | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/users', { credentials: 'same-origin' });
      if (!response.ok) throw new Error('bad');
      setData((await response.json()) as Payload);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (data?.users || []).filter(
      (user) =>
        (filter === 'all' || user.provider === filter) &&
        (!needle ||
          user.email.toLowerCase().includes(needle) ||
          user.name.toLowerCase().includes(needle)),
    );
  }, [data, filter, query]);

  const remove = async (user: UserRow) => {
    if (!window.confirm(t.admin.users.confirm)) return;
    await fetch(`/api/admin/users/${user.id}`, { method: 'DELETE', credentials: 'same-origin' });
    load();
  };

  if (failed) return <Empty text={t.state.failed} />;
  if (!data) return <Loading />;

  return (
    <div className="users">
      <div className="stats">
        <div className="stat">
          <strong>{data.total}</strong>
          <span>{t.admin.users.total}</span>
        </div>
        <div className="stat">
          <strong>{data.byProvider.github || 0}</strong>
          <span>GitHub</span>
        </div>
        <div className="stat">
          <strong>{data.byProvider.google || 0}</strong>
          <span>Google</span>
        </div>
        <div className="stat">
          <strong>{data.byProvider.email || 0}</strong>
          <span>{t.admin.users.email}</span>
        </div>
        <div className="stat">
          <strong>{data.signedIn}</strong>
          <span>{t.admin.users.signedIn}</span>
        </div>
      </div>
      <div className="users-tools">
        <div className="segmented" role="radiogroup" aria-label={t.admin.users.filter}>
          {FILTERS.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={filter === id}
              onClick={() => setFilter(id)}
            >
              {id === 'all'
                ? t.admin.users.all
                : id === 'email'
                  ? t.admin.users.email
                  : id === 'github'
                    ? 'GitHub'
                    : 'Google'}
            </button>
          ))}
        </div>
        <input
          className="select"
          type="search"
          value={query}
          placeholder={t.admin.users.search}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {visible.length === 0 ? <Empty text={t.admin.users.empty} /> : null}
      <ul className="rows">
        {visible.map((user) => (
          <li key={user.id} className="row">
            <div>
              <strong>
                <ProviderMark provider={user.provider} /> {user.name}
              </strong>
              {user.verified ? null : <span className="muted"> · {t.admin.users.unverified}</span>}
              <small dir="ltr">{user.email}</small>
              <small>
                {t.admin.users.joined} {stamp(user.created, lang)} · {t.admin.users.last}{' '}
                {stamp(user.lastLogin, lang)}
              </small>
            </div>
            <div className="row-actions">
              <button type="button" className="btn" onClick={() => remove(user)}>
                {t.admin.remove}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
