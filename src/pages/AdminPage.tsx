import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { GithubMark, Icon } from '../components/Icon';
import { AdminUsers } from '../components/AdminUsers';
import { Empty, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { useAuth } from '../lib/auth';
import {
  looseParse,
  parsePlaylist,
  toCategoriesJson,
  toM3u,
  type PlaylistChannel,
} from '../../functions/core/playlist';

interface Server {
  name: string;
  url: string;
}

interface Row {
  id: string;
  name: string;
  url: string;
  logo: string;
  group: string;
  sort: number;
  enabled: boolean;
  servers: Server[];
  expires: number;
  days: number;
}

interface Listing {
  total: number;
  stats: { total: number; shown: number; expired: number; timed: number };
  groups: { name: string; count: number }[];
  channels: Row[];
}

type Scope = 'all' | 'group' | 'expired';
type State = 'all' | 'active' | 'hidden' | 'timed' | 'expired';
type Choice = 'json' | 'm3u' | null;

const MAX_FILE = 16_000_000;
const CHUNK = 300;
const PAGE = 60;
const ALL_DAYS = 127;
const ALL_GROUPS = '\u0000all';

const blank = {
  name: '',
  url: '',
  logo: '',
  group: '',
  sort: 0,
  enabled: true,
  servers: '',
  duration: '',
  days: ALL_DAYS,
};

const send = (method: string, path: string, body?: unknown) =>
  fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const serversText = (list: Server[]): string =>
  list.map((item) => (item.name ? `${item.name} | ${item.url}` : item.url)).join('\n');

const parseServers = (value: string): Server[] =>
  value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const bar = line.lastIndexOf('|');
      if (bar > 0 && !/^https?:\/\//i.test(line.slice(0, bar).trim())) {
        return { name: line.slice(0, bar).trim(), url: line.slice(bar + 1).trim() };
      }
      return { name: '', url: line };
    });

function DaysPicker({
  value,
  onChange,
  label,
  everyDay,
  lang,
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
  everyDay: string;
  lang: string;
}) {
  const names = useMemo(() => {
    const format = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en-GB', { weekday: 'short' });
    return Array.from({ length: 7 }, (_, index) => format.format(new Date(Date.UTC(2023, 0, 1 + index))));
  }, [lang]);
  return (
    <div className="ad-days" role="group" aria-label={label}>
      <span className="ad-label">{label}</span>
      <div className="ad-day-row">
        {names.map((name, index) => (
          <button
            key={name + index}
            type="button"
            className="ad-day"
            aria-pressed={(value & (1 << index)) !== 0}
            onClick={() => {
              const next = value ^ (1 << index);
              if (next !== 0) onChange(next);
            }}
          >
            {name}
          </button>
        ))}
        <button
          type="button"
          className="ad-day ad-day-all"
          aria-pressed={value === ALL_DAYS}
          onClick={() => onChange(ALL_DAYS)}
        >
          {everyDay}
        </button>
      </div>
    </div>
  );
}

function Dialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [onClose]);
  return (
    <div className="ad-back" role="presentation" onClick={onClose}>
      <div
        className="ad-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}

export function AdminPage({ status }: { status: string }) {
  const { t, lang } = useApp();
  const { admin, ready, signOut } = useAuth();
  const o = t.admin.ops;
  const [data, setData] = useState<Listing | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [replace, setReplace] = useState(false);
  const [importDuration, setImportDuration] = useState('0');
  const [importDays, setImportDays] = useState(ALL_DAYS);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [tab, setTab] = useState<'channels' | 'users'>('channels');
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState(ALL_GROUPS);
  const [state, setState] = useState<State>('all');
  const [scope, setScope] = useState<Scope>('all');
  const [bulkDuration, setBulkDuration] = useState('30');
  const [bulkDays, setBulkDays] = useState(ALL_DAYS);
  const [convert, setConvert] = useState<{
    file: string;
    count: number;
    resolve: (choice: Choice) => void;
  } | null>(null);
  const [converted, setConverted] = useState<{ name: string; url: string }[]>([]);
  const [confirm, setConfirm] = useState<{
    body: string;
    word: string;
    run: () => Promise<void>;
  } | null>(null);
  const [typed, setTyped] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const importing = progress !== null;

  const fetchPage = useCallback(
    async (offset: number): Promise<Listing | null> => {
      const params = new URLSearchParams({ offset: String(offset), limit: String(PAGE), state });
      if (query.trim()) params.set('q', query.trim());
      if (groupFilter !== ALL_GROUPS) params.set('group', groupFilter);
      const response = await fetch(`/api/admin/channels?${params}`, { credentials: 'same-origin' });
      if (!response.ok) return null;
      return (await response.json()) as Listing;
    },
    [query, groupFilter, state],
  );

  const load = useCallback(async () => {
    const page = await fetchPage(0);
    if (!page) {
      setRows([]);
      return setData({ total: 0, stats: { total: 0, shown: 0, expired: 0, timed: 0 }, groups: [], channels: [] });
    }
    setData(page);
    setRows(page.channels);
  }, [fetchPage]);

  useEffect(() => {
    if (!admin) return;
    const timer = window.setTimeout(load, 250);
    return () => window.clearTimeout(timer);
  }, [admin, load]);

  const more = async () => {
    setLoadingMore(true);
    try {
      const page = await fetchPage(rows.length);
      if (page) setRows((now) => [...now, ...page.channels]);
    } finally {
      setLoadingMore(false);
    }
  };

  if (!ready) return <Loading />;
  if (!admin) {
    const reasons = t.admin.reasons as Record<string, string>;
    return (
      <div className="auth">
        <div className="auth-card">
          <h1>{t.admin.signInTitle}</h1>
          <p className="muted">{t.admin.signInBody}</p>
          {reasons[status] ? (
            <div className="notice" data-tone="error" role="alert">
              {reasons[status]}
            </div>
          ) : null}
          <a className="btn btn-primary btn-wide" href="/api/auth/github">
            <GithubMark />
            <span>{t.admin.signInGithub}</span>
          </a>
        </div>
      </div>
    );
  }

  const fmtDate = (seconds: number) =>
    new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en-GB', { dateStyle: 'medium' }).format(
      new Date(seconds * 1000),
    );

  const expiryText = (seconds: number) => {
    if (!seconds) return o.never;
    if (seconds * 1000 <= Date.now()) return o.expiredTag;
    return o.endsOn.replace('{date}', fmtDate(seconds));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    const payload: Record<string, unknown> = {
      name: form.name,
      url: form.url,
      logo: form.logo,
      group: form.group,
      sort: form.sort,
      enabled: form.enabled,
      servers: parseServers(form.servers),
      days: form.days,
    };
    if (form.duration.trim() !== '') payload.durationDays = Number(form.duration);
    const response = editing
      ? await send('PUT', `/api/admin/channels/${editing}`, payload)
      : await send('POST', '/api/admin/channels', payload);
    if (!response.ok) return setError(t.auth.errors.generic);
    setForm(blank);
    setEditing('');
    setMessage(t.admin.saved);
    load();
  };

  const ask = (file: string, count: number) =>
    new Promise<Choice>((resolve) => setConvert({ file, count, resolve }));

  const answer = (choice: Choice) => {
    convert?.resolve(choice);
    setConvert(null);
  };

  const upload = async (channels: PlaylistChannel[]) => {
    const total = channels.length;
    const duration = Number(importDuration) || 0;
    let added = 0;
    let skipped = 0;
    let invalid = 0;
    setProgress({ done: 0, total });
    if (total === 0 && replace) {
      const response = await send('POST', '/api/admin/channels/import', { channels: [], replace: true });
      if (!response.ok) throw new Error('failed');
    }
    for (let start = 0; start < total; start += CHUNK) {
      const slice = channels.slice(start, start + CHUNK).map((item) => ({
        name: item.name,
        url: item.url,
        logo: item.logo,
        group: item.group,
        alt: item.alt,
      }));
      const response = await send('POST', '/api/admin/channels/import', {
        channels: slice,
        replace: replace && start === 0,
        durationDays: duration,
        days: importDays,
      });
      if (!response.ok) throw new Error('failed');
      const body = (await response.json()) as { added: number; skipped: number; invalid: number };
      added += body.added;
      skipped += body.skipped;
      invalid += body.invalid;
      setProgress({ done: Math.min(total, start + CHUNK), total });
    }
    return { added, skipped, invalid };
  };

  const importFiles = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setConverted([]);
    const files = Array.from(fileInput.current?.files || []);
    if (!files.length) return;
    if (files.reduce((sum, file) => sum + file.size, 0) > MAX_FILE) return setError(t.admin.importBig);
    if (replace && !window.confirm(t.admin.importConfirm)) return;
    try {
      const collected: PlaylistChannel[] = [];
      const known = new Set<string>();
      const downloads: { name: string; url: string }[] = [];
      for (const file of files) {
        const source = await file.text();
        let found = parsePlaylist(source).channels;
        if (found.length === 0) {
          const guessed = looseParse(source);
          if (guessed.length === 0) continue;
          const choice = await ask(file.name, guessed.length);
          if (!choice) return;
          const output = choice === 'json' ? toCategoriesJson(guessed) : toM3u(guessed);
          const blob = new Blob([output], {
            type: choice === 'json' ? 'application/json' : 'audio/x-mpegurl',
          });
          const base = file.name.replace(/\.[^.]+$/, '');
          downloads.push({
            name: `${base}.${choice === 'json' ? 'json' : 'm3u'}`,
            url: URL.createObjectURL(blob),
          });
          found = guessed;
        }
        for (const channel of found) {
          if (known.has(channel.url)) continue;
          known.add(channel.url);
          collected.push(channel);
        }
      }
      if (collected.length === 0) return setError(t.admin.importEmpty);
      const result = await upload(collected.slice(0, 30000));
      setConverted(downloads);
      setMessage(
        t.admin.importDone
          .replace('{added}', String(result.added))
          .replace('{skipped}', String(result.skipped))
          .replace('{invalid}', String(result.invalid)),
      );
      if (fileInput.current) fileInput.current.value = '';
      setReplace(false);
      load();
    } catch {
      setError(t.auth.errors.generic);
    } finally {
      setProgress(null);
    }
  };

  const edit = (row: Row) => {
    setEditing(row.id);
    setForm({
      name: row.name,
      url: row.url,
      logo: row.logo,
      group: row.group,
      sort: row.sort,
      enabled: row.enabled,
      servers: serversText(row.servers),
      duration: '',
      days: row.days || ALL_DAYS,
    });
    document.getElementById('ad-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const remove = async (row: Row) => {
    if (!window.confirm(t.admin.confirm)) return;
    await send('DELETE', `/api/admin/channels/${row.id}`);
    load();
  };

  const scopeBody = (): Record<string, unknown> => {
    if (scope === 'group' && groupFilter !== ALL_GROUPS) return { group: groupFilter };
    if (scope === 'expired') return { state: 'expired' };
    return {};
  };

  const bulk = async (patch: Record<string, unknown>) => {
    setError('');
    setMessage('');
    const response = await send('POST', '/api/admin/channels/schedule', { ...scopeBody(), ...patch });
    if (!response.ok) return setError(t.auth.errors.generic);
    const body = (await response.json()) as { changed: number };
    setMessage(o.changed.replace('{n}', String(body.changed)));
    load();
  };

  const wipe = (kind: 'all' | 'group' | 'expired') => {
    const total = data?.stats.total || 0;
    const query =
      kind === 'all'
        ? '?all=1'
        : kind === 'expired'
          ? '?expired=1'
          : `?group=${encodeURIComponent(groupFilter === ALL_GROUPS ? '' : groupFilter)}`;
    setTyped('');
    setConfirm({
      body:
        kind === 'all'
          ? o.deleteAllBody.replace('{n}', String(total)).replace('{word}', o.deleteWord)
          : kind === 'group'
            ? o.deleteGroupBody
            : o.deleteExpiredBody,
      word: kind === 'all' ? o.deleteWord : '',
      run: async () => {
        const response = await send('DELETE', `/api/admin/channels${query}`);
        if (!response.ok) return setError(t.auth.errors.generic);
        const body = (await response.json()) as { removed: number };
        setMessage(o.removed.replace('{n}', String(body.removed)));
        load();
      },
    });
  };

  const stats = data?.stats;
  const groupSelected = groupFilter !== ALL_GROUPS;

  return (
    <div className="page ad-page">
      <div className="admin-head">
        <h1 className="page-title">{t.admin.title}</h1>
        <div className="admin-who">
          <span dir="ltr">@{admin.login}</span>
          <button type="button" className="btn" onClick={() => signOut()}>
            {t.auth.signOut}
          </button>
        </div>
      </div>
      <div className="segmented admin-tabs" role="radiogroup" aria-label={t.admin.title}>
        <button type="button" role="radio" aria-checked={tab === 'channels'} onClick={() => setTab('channels')}>
          {t.admin.tabs.channels}
        </button>
        <button type="button" role="radio" aria-checked={tab === 'users'} onClick={() => setTab('users')}>
          {t.admin.tabs.users}
        </button>
      </div>
      {tab === 'users' ? <AdminUsers /> : null}

      <div className="ad" hidden={tab !== 'channels'}>
        {error ? (
          <div className="notice" data-tone="error" role="alert">
            {error}
          </div>
        ) : null}
        {message ? (
          <div className="notice" data-tone="ok">
            {message}
          </div>
        ) : null}

        <div className="stats">
          <div className="stat">
            <strong>{stats?.total ?? 0}</strong>
            <span>{o.stats.total}</span>
          </div>
          <div className="stat">
            <strong>{stats?.shown ?? 0}</strong>
            <span>{o.stats.visible}</span>
          </div>
          <div className="stat">
            <strong>{stats?.timed ?? 0}</strong>
            <span>{o.stats.timed}</span>
          </div>
          <div className="stat">
            <strong>{stats?.expired ?? 0}</strong>
            <span>{o.stats.expired}</span>
          </div>
        </div>

        <section className="ad-card">
          <h2 className="ad-title">{t.admin.importTitle}</h2>
          <form onSubmit={importFiles} className="ad-grid">
            <label className="ad-drop wide">
              <Icon name="expand" size={26} />
              <strong>{t.admin.importFile}</strong>
              <small>{o.importHint}</small>
              <input
                ref={fileInput}
                type="file"
                multiple
                accept=".m3u,.m3u8,.json,.txt,.csv,audio/x-mpegurl,application/vnd.apple.mpegurl,application/json,text/plain"
                required
              />
            </label>
            <label className="field">
              <span>{o.duration}</span>
              <input
                type="number"
                min={0}
                max={3650}
                value={importDuration}
                onChange={(event) => setImportDuration(event.target.value)}
              />
              <span className="ad-presets">
                {(
                  [
                    ['0', o.presets.none],
                    ['7', o.presets.d7],
                    ['30', o.presets.d30],
                    ['90', o.presets.d90],
                    ['365', o.presets.d365],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className="chip"
                    aria-pressed={importDuration === value}
                    onClick={() => setImportDuration(value)}
                  >
                    {label}
                  </button>
                ))}
              </span>
            </label>
            <DaysPicker
              value={importDays}
              onChange={setImportDays}
              label={o.daysLabel}
              everyDay={o.everyDay}
              lang={lang}
            />
            <label className="ad-check wide">
              <input type="checkbox" checked={replace} onChange={(event) => setReplace(event.target.checked)} />
              <span>{t.admin.importReplace}</span>
            </label>
            {progress ? (
              <div className="ad-progress wide" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}>
                <div style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
                <small>{o.progress.replace('{done}', String(progress.done)).replace('{total}', String(progress.total))}</small>
              </div>
            ) : null}
            <div className="row-actions wide">
              <button type="submit" className="btn btn-primary" disabled={importing}>
                {importing ? t.admin.importBusy : t.admin.importRun}
              </button>
              {converted.map((item) => (
                <a key={item.url} className="btn" href={item.url} download={item.name}>
                  {o.convertDownload}: {item.name}
                </a>
              ))}
            </div>
          </form>
        </section>

        <section className="ad-card" id="ad-form">
          <h2 className="ad-title">{o.addTitle}</h2>
          <form onSubmit={submit} className="ad-grid">
            <label className="field">
              <span>{t.admin.name}</span>
              <input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                maxLength={80}
                required
              />
            </label>
            <label className="field">
              <span>{t.admin.group}</span>
              <input
                value={form.group}
                onChange={(event) => setForm({ ...form, group: event.target.value })}
                maxLength={60}
              />
            </label>
            <label className="field wide">
              <span>{t.admin.url}</span>
              <input
                dir="ltr"
                type="url"
                value={form.url}
                onChange={(event) => setForm({ ...form, url: event.target.value })}
                required
              />
            </label>
            <label className="field wide">
              <span>{o.servers}</span>
              <textarea
                dir="ltr"
                rows={3}
                value={form.servers}
                onChange={(event) => setForm({ ...form, servers: event.target.value })}
              />
            </label>
            <label className="field">
              <span>{t.admin.logo}</span>
              <input
                dir="ltr"
                type="url"
                value={form.logo}
                onChange={(event) => setForm({ ...form, logo: event.target.value })}
              />
            </label>
            <label className="field">
              <span>{t.admin.sort}</span>
              <input
                type="number"
                value={form.sort}
                onChange={(event) => setForm({ ...form, sort: Number(event.target.value) })}
              />
            </label>
            <label className="field">
              <span>{o.duration}</span>
              <input
                type="number"
                min={0}
                max={3650}
                value={form.duration}
                placeholder={editing ? o.keepDuration : '0'}
                onChange={(event) => setForm({ ...form, duration: event.target.value })}
              />
            </label>
            <DaysPicker
              value={form.days}
              onChange={(days) => setForm({ ...form, days })}
              label={o.daysLabel}
              everyDay={o.everyDay}
              lang={lang}
            />
            <label className="ad-check wide">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(event) => setForm({ ...form, enabled: event.target.checked })}
              />
              <span>{t.admin.enabled}</span>
            </label>
            <div className="row-actions wide">
              <button type="submit" className="btn btn-primary">
                {editing ? t.admin.save : t.admin.add}
              </button>
              {editing ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setEditing('');
                    setForm(blank);
                  }}
                >
                  {t.admin.cancel}
                </button>
              ) : null}
            </div>
          </form>
        </section>

        <section className="ad-card">
          <h2 className="ad-title">{o.manageTitle}</h2>
          <div className="ad-filters">
            <label className="search">
              <Icon name="search" size={18} />
              <input
                type="search"
                value={query}
                placeholder={o.search}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <select
              className="select"
              value={groupFilter}
              onChange={(event) => setGroupFilter(event.target.value)}
              aria-label={o.allGroups}
            >
              <option value={ALL_GROUPS}>{o.allGroups}</option>
              {data?.groups.map((item) => (
                <option key={item.name} value={item.name}>
                  {`${item.name || '-'} (${item.count})`}
                </option>
              ))}
            </select>
            <div className="ad-states">
              {(['all', 'active', 'hidden', 'timed', 'expired'] as State[]).map((item) => (
                <button
                  key={item}
                  type="button"
                  className="chip"
                  aria-pressed={state === item}
                  onClick={() => setState(item)}
                >
                  {o.states[item]}
                </button>
              ))}
            </div>
          </div>

          <div className="ad-bulk">
            <h3>{o.bulkTitle}</h3>
            <div className="ad-bulk-grid">
              <label className="field">
                <span>{o.bulkScope}</span>
                <select className="select" value={scope} onChange={(event) => setScope(event.target.value as Scope)}>
                  <option value="all">{o.scopeAll}</option>
                  <option value="group" disabled={!groupSelected}>
                    {o.scopeGroup}
                  </option>
                  <option value="expired">{o.scopeExpired}</option>
                </select>
              </label>
              <label className="field">
                <span>{o.duration}</span>
                <input
                  type="number"
                  min={0}
                  max={3650}
                  value={bulkDuration}
                  onChange={(event) => setBulkDuration(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="btn"
                onClick={() => bulk({ durationDays: Number(bulkDuration) || 0 })}
              >
                {o.setDuration}
              </button>
            </div>
            <DaysPicker
              value={bulkDays}
              onChange={setBulkDays}
              label={o.daysLabel}
              everyDay={o.everyDay}
              lang={lang}
            />
            <div className="row-actions">
              <button type="button" className="btn" onClick={() => bulk({ days: bulkDays })}>
                {o.setDays}
              </button>
              <button type="button" className="btn" onClick={() => bulk({ enabled: true })}>
                {o.showAll}
              </button>
              <button type="button" className="btn" onClick={() => bulk({ enabled: false })}>
                {o.hideAll}
              </button>
            </div>
            <div className="row-actions ad-danger">
              {groupSelected ? (
                <button type="button" className="btn btn-danger" onClick={() => wipe('group')}>
                  <Icon name="trash" size={16} />
                  <span>{o.deleteGroup}</span>
                </button>
              ) : null}
              <button type="button" className="btn btn-danger" onClick={() => wipe('expired')}>
                <Icon name="trash" size={16} />
                <span>{o.deleteExpired}</span>
              </button>
              <button type="button" className="btn btn-danger" onClick={() => wipe('all')}>
                <Icon name="trash" size={16} />
                <span>{o.deleteAll}</span>
              </button>
            </div>
          </div>

          {data === null ? <Loading /> : null}
          {data && rows.length === 0 ? <Empty text={t.admin.empty} /> : null}
          <ul className="ad-rows">
            {rows.map((row) => (
              <li key={row.id} className="ad-row" data-expired={row.expires > 0 && row.expires * 1000 <= Date.now()}>
                <div className="ad-row-main">
                  <strong>{row.name}</strong>
                  <small dir="ltr">{row.url}</small>
                  <span className="ad-tags">
                    {row.group ? <em>{row.group}</em> : null}
                    {row.enabled ? null : <em data-tone="warn">{o.hiddenTag}</em>}
                    {row.servers.length ? <em>{row.servers.length + 1}x</em> : null}
                    <em data-tone={row.expires && row.expires * 1000 <= Date.now() ? 'bad' : undefined}>
                      {expiryText(row.expires)}
                    </em>
                  </span>
                </div>
                <div className="row-actions">
                  <button type="button" className="btn" onClick={() => edit(row)}>
                    {t.admin.edit}
                  </button>
                  <button type="button" className="btn" onClick={() => remove(row)}>
                    {t.admin.remove}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {data ? (
            <div className="ad-more">
              <small className="muted">
                {o.showing.replace('{n}', String(rows.length)).replace('{total}', String(data.total))}
              </small>
              {rows.length < data.total ? (
                <button type="button" className="btn" disabled={loadingMore} onClick={more}>
                  {o.loadMore}
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>

      {convert ? (
        <Dialog title={o.convertTitle} onClose={() => answer(null)}>
          <p className="muted">{o.convertBody.replace('{n}', String(convert.count)).replace('{file}', convert.file)}</p>
          <div className="ad-choices">
            <button type="button" className="ad-choice" onClick={() => answer('json')}>
              <strong>{o.convertJson}</strong>
              <small>{o.convertJsonHint}</small>
            </button>
            <button type="button" className="ad-choice" onClick={() => answer('m3u')}>
              <strong>{o.convertM3u}</strong>
              <small>{o.convertM3uHint}</small>
            </button>
          </div>
          <div className="row-actions">
            <button type="button" className="btn" onClick={() => answer(null)}>
              {o.convertCancel}
            </button>
          </div>
        </Dialog>
      ) : null}

      {confirm ? (
        <Dialog title={o.confirm} onClose={() => setConfirm(null)}>
          <p>{confirm.body}</p>
          {confirm.word ? (
            <input
              className="select"
              value={typed}
              autoFocus
              onChange={(event) => setTyped(event.target.value)}
              aria-label={confirm.word}
            />
          ) : null}
          <div className="row-actions">
            <button
              type="button"
              className="btn btn-danger"
              disabled={Boolean(confirm.word) && typed.trim() !== confirm.word}
              onClick={async () => {
                const run = confirm.run;
                setConfirm(null);
                await run();
              }}
            >
              {o.confirm}
            </button>
            <button type="button" className="btn" onClick={() => setConfirm(null)}>
              {t.admin.cancel}
            </button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
