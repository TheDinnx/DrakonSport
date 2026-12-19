import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { GithubMark } from '../components/Icon';
import { AdminUsers } from '../components/AdminUsers';
import { Empty, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { useAuth } from '../lib/auth';

interface Row {
  id: string;
  name: string;
  url: string;
  logo: string;
  group: string;
  sort: number;
  enabled: boolean;
}

const MAX_FILE = 4_000_000;

const blank = { name: '', url: '', logo: '', group: '', sort: 0, enabled: true };

const send = (method: string, path: string, body?: unknown) =>
  fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export function AdminPage({ status }: { status: string }) {
  const { t } = useApp();
  const { admin, ready, signOut } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [replace, setReplace] = useState(false);
  const [importing, setImporting] = useState(false);
  const [tab, setTab] = useState<'channels' | 'users'>('channels');
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/channels', { credentials: 'same-origin' });
    if (!response.ok) return setRows([]);
    const body = (await response.json()) as { channels: Row[] };
    setRows(body.channels);
  }, []);

  useEffect(() => {
    if (admin) load();
  }, [admin, load]);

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

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    const response = editing
      ? await send('PUT', `/api/admin/channels/${editing}`, form)
      : await send('POST', '/api/admin/channels', form);
    if (!response.ok) return setError(t.auth.errors.generic);
    setForm(blank);
    setEditing('');
    setMessage(t.admin.saved);
    load();
  };

  const importPlaylist = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    const files = Array.from(fileInput.current?.files || []);
    if (!files.length) return;
    if (files.reduce((sum, file) => sum + file.size, 0) > MAX_FILE) {
      return setError(t.admin.importBig);
    }
    if (replace && !window.confirm(t.admin.importConfirm)) return;
    setImporting(true);
    try {
      const playlist = (await Promise.all(files.map((file) => file.text()))).join('\n');
      const response = await send('POST', '/api/admin/channels/import', { playlist, replace });
      if (response.status === 400) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        return setError(body.error === 'empty_playlist' ? t.admin.importEmpty : t.auth.errors.generic);
      }
      if (!response.ok) return setError(t.auth.errors.generic);
      const body = (await response.json()) as { added: number; skipped: number; invalid: number };
      setMessage(
        t.admin.importDone
          .replace('{added}', String(body.added))
          .replace('{skipped}', String(body.skipped))
          .replace('{invalid}', String(body.invalid)),
      );
      if (fileInput.current) fileInput.current.value = '';
      setReplace(false);
      load();
    } catch {
      setError(t.auth.errors.generic);
    } finally {
      setImporting(false);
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
    });
    window.scrollTo({ top: 0 });
  };

  const remove = async (row: Row) => {
    if (!window.confirm(t.admin.confirm)) return;
    await send('DELETE', `/api/admin/channels/${row.id}`);
    load();
  };

  return (
    <div className="page">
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
      <div className="admin" hidden={tab !== 'channels'}>
        <form onSubmit={submit}>
          {error ? (
            <div className="notice wide" data-tone="error">
              {error}
            </div>
          ) : null}
          {message ? (
            <div className="notice wide" data-tone="ok">
              {message}
            </div>
          ) : null}
          <label className="field">
            <span>{t.admin.name}</span>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              maxLength={80}
              required
            />
          </label>
          <label className="field">
            <span>{t.admin.group}</span>
            <input
              value={form.group}
              onChange={(e) => setForm({ ...form, group: e.target.value })}
              maxLength={60}
            />
          </label>
          <label className="field wide">
            <span>{t.admin.url}</span>
            <input
              dir="ltr"
              type="url"
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              required
            />
          </label>
          <label className="field">
            <span>{t.admin.logo}</span>
            <input
              dir="ltr"
              type="url"
              value={form.logo}
              onChange={(e) => setForm({ ...form, logo: e.target.value })}
            />
          </label>
          <label className="field">
            <span>{t.admin.sort}</span>
            <input
              type="number"
              value={form.sort}
              onChange={(e) => setForm({ ...form, sort: Number(e.target.value) })}
            />
          </label>
          <label className="field wide">
            <span>
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                style={{ width: 'auto', marginInlineEnd: 8 }}
              />
              {t.admin.enabled}
            </span>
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

        <form onSubmit={importPlaylist}>
          <h2 className="wide">{t.admin.importTitle}</h2>
          <label className="field wide">
            <span>{t.admin.importFile}</span>
            <input
              ref={fileInput}
              type="file"
              multiple
              accept=".m3u,.m3u8,.txt,audio/x-mpegurl,application/vnd.apple.mpegurl,application/x-mpegurl"
              required
            />
          </label>
          <label className="field wide">
            <span>
              <input
                type="checkbox"
                checked={replace}
                onChange={(e) => setReplace(e.target.checked)}
                style={{ width: 'auto', marginInlineEnd: 8 }}
              />
              {t.admin.importReplace}
            </span>
          </label>
          <div className="row-actions wide">
            <button type="submit" className="btn btn-primary" disabled={importing}>
              {importing ? t.admin.importBusy : t.admin.importRun}
            </button>
          </div>
        </form>

        {rows === null ? <Loading /> : null}
        {rows && rows.length === 0 ? <Empty text={t.admin.empty} /> : null}
        <ul className="rows">
          {rows?.map((row) => (
            <li key={row.id} className="row">
              <div>
                <strong>{row.name}</strong>
                {row.enabled ? null : <span className="muted"> · {t.admin.hidden}</span>}
                <small dir="ltr">{row.url}</small>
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
      </div>
    </div>
  );
}
