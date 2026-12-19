import { useState, type FormEvent } from 'react';
import { GithubMark, GoogleMark } from '../components/Icon';
import { useApp } from '../i18n';
import { post, useAuth } from '../lib/auth';
import { go, useRoute } from '../lib/router';

type Mode = 'signin' | 'signup' | 'verify' | 'forgot' | 'reset';

export function AccountPage() {
  const { t, lang } = useApp();
  const { user, admin, refresh, signOut } = useAuth();
  const route = useRoute();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  if (user) {
    return (
      <div className="auth">
        <div className="auth-card">
          <h1>{user.name}</h1>
          <p className="muted">
            {t.auth.signedAs} {user.email}
          </p>
          {admin ? (
            <button type="button" className="btn btn-wide" onClick={() => go('admin')}>
              {t.nav.admin}
            </button>
          ) : null}
          <button type="button" className="btn btn-wide" onClick={() => signOut()}>
            {t.auth.signOut}
          </button>
        </div>
      </div>
    );
  }

  const fail = (code: string | undefined) => {
    const table = t.auth.errors as Record<string, string>;
    setError(table[code || 'generic'] || t.auth.errors.generic);
  };

  const run = async (path: string, body: Record<string, unknown>, onOk: (d: any) => void) => {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const { status, data } = await post(path, { ...body, email, lang });
      if (status >= 200 && status < 300) onOk(data);
      else fail(data.error);
    } catch {
      fail(undefined);
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    await refresh();
    setPassword('');
    setCode('');
    go('scores');
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (mode === 'signin') {
      run('/api/auth/login', { password }, (d) => (d.needsVerify ? setMode('verify') : finish()));
    } else if (mode === 'signup') {
      run('/api/auth/signup', { password, name }, (d) => (d.verified ? finish() : setMode('verify')));
    } else if (mode === 'verify') {
      run('/api/auth/verify', { code }, finish);
    } else if (mode === 'forgot') {
      run('/api/auth/forgot', {}, () => setMode('reset'));
    } else {
      run('/api/auth/reset', { code, password }, finish);
    }
  };

  const resend = () =>
    run(mode === 'reset' ? '/api/auth/forgot' : '/api/auth/resend', {}, () =>
      setInfo(t.auth.resent),
    );

  const title =
    mode === 'signin'
      ? t.auth.signIn
      : mode === 'signup'
        ? t.auth.signUp
        : mode === 'verify'
          ? t.auth.verifyTitle
          : t.auth.resetTitle;

  const needsCode = mode === 'verify' || mode === 'reset';
  const oauthNotes = t.auth.oauth as Record<string, string>;
  const shownError = error || (route.name === 'account' ? oauthNotes[route.param] || '' : '');

  return (
    <div className="auth">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>{title}</h1>
        {mode === 'verify' ? (
          <p className="muted">
            {t.auth.verifyBody} <strong dir="ltr">{email}</strong>
          </p>
        ) : null}
        {mode === 'forgot' ? <p className="muted">{t.auth.resetBody}</p> : null}
        {shownError ? (
          <div className="notice" data-tone="error" role="alert">
            {shownError}
          </div>
        ) : null}
        {info ? (
          <div className="notice" data-tone="ok" role="status">
            {info}
          </div>
        ) : null}

        {mode === 'signin' || mode === 'signup' ? (
          <div className="oauth">
            <a className="btn btn-wide oauth-btn" href="/api/auth/github?mode=user">
              <GithubMark />
              <span>{t.auth.withGithub}</span>
            </a>
            <a className="btn btn-wide oauth-btn" href="/api/auth/google">
              <GoogleMark />
              <span>{t.auth.withGoogle}</span>
            </a>
            <p className="muted oauth-or">{t.auth.or}</p>
          </div>
        ) : null}

        {mode === 'signup' ? (
          <label className="field">
            <span>{t.auth.name}</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              maxLength={60}
            />
          </label>
        ) : null}

        <label className="field">
          <span>{t.auth.email}</span>
          <input
            type="email"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            inputMode="email"
            readOnly={needsCode}
          />
        </label>

        {needsCode ? (
          <label className="field">
            <span>{t.auth.code}</span>
            <input
              className="code-input"
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
            />
          </label>
        ) : null}

        {mode === 'signin' || mode === 'signup' || mode === 'reset' ? (
          <label className="field">
            <span>{mode === 'reset' ? t.auth.newPassword : t.auth.password}</span>
            <input
              type="password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              maxLength={128}
            />
            {mode !== 'signin' ? <small className="muted">{t.auth.passwordHint}</small> : null}
          </label>
        ) : null}

        <button type="submit" className="btn btn-primary btn-wide" disabled={busy}>
          {busy
            ? t.auth.working
            : mode === 'signin'
              ? t.auth.signIn
              : mode === 'signup'
                ? t.auth.signUp
                : mode === 'verify'
                  ? t.auth.verify
                  : mode === 'forgot'
                    ? t.auth.sendCode
                    : t.auth.resetDone}
        </button>

        {needsCode ? (
          <button type="button" className="link" onClick={resend} disabled={busy}>
            {t.auth.resend}
          </button>
        ) : null}

        {mode === 'signin' ? (
          <>
            <button type="button" className="link" onClick={() => setMode('forgot')}>
              {t.auth.forgot}
            </button>
            <p className="muted">
              {t.auth.noAccount}{' '}
              <button type="button" className="link" onClick={() => setMode('signup')}>
                {t.auth.signUp}
              </button>
            </p>
          </>
        ) : (
          <p className="muted">
            {t.auth.haveAccount}{' '}
            <button type="button" className="link" onClick={() => setMode('signin')}>
              {t.auth.signIn}
            </button>
          </p>
        )}
      </form>
    </div>
  );
}
