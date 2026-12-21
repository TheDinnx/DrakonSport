import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AccountProfile } from '../components/AccountProfile';
import { CodeHelper } from '../components/CodeHelper';
import { TwoFactorSetup } from '../components/TwoFactor';
import { GithubMark, GoogleMark } from '../components/Icon';
import { useApp } from '../i18n';
import { post, useAuth } from '../lib/auth';
import { go, useRoute } from '../lib/router';

type Mode = 'signin' | 'signup' | 'verify' | 'forgot' | 'reset' | 'twofa';

export function AccountPage() {
  const { t, lang } = useApp();
  const { user, refresh } = useAuth();
  const route = useRoute();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [challenge, setChallenge] = useState('');
  const [second, setSecond] = useState('');
  const [offer, setOffer] = useState(false);

  const form = useRef<HTMLFormElement>(null);
  const tried = useRef('');
  const typed = mode === 'twofa' ? second : mode === 'verify' ? code : '';

  useEffect(() => {
    if (busy || !/^\d{6}$/.test(typed) || typed === tried.current) return;
    tried.current = typed;
    form.current?.requestSubmit();
  }, [typed, busy]);

  useEffect(() => {
    if (!user && route.name === 'account' && route.param === '2fa') setMode('twofa');
  }, [user, route.name, route.param]);

  if (user) {
    if (offer) {
      const leave = () => {
        setOffer(false);
        go('scores');
      };
      return (
        <div className="auth">
          <div className="auth-card">
            <TwoFactorSetup onDone={leave} onSkip={leave} />
          </div>
        </div>
      );
    }
    return <AccountProfile />;
  }

  const fail = (code: string | undefined) => {
    const table = t.auth.errors as Record<string, string>;
    setError(table[code || 'generic'] || `${t.auth.errors.generic} (${code})`);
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

  const finishNew = async () => {
    setOffer(true);
    await refresh();
    setPassword('');
    setCode('');
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (mode === 'twofa') {
      run('/api/auth/2fa/login', { challenge, code: second }, finish);
    } else if (mode === 'signin') {
      run('/api/auth/login', { password }, (d) => {
        if (d.needs2fa) {
          setChallenge(d.challenge || '');
          setSecond('');
          setMode('twofa');
        } else if (d.needsVerify) {
          setMode('verify');
        } else {
          finish();
        }
      });
    } else if (mode === 'signup') {
      run('/api/auth/signup', { password, name }, (d) => (d.verified ? finishNew() : setMode('verify')));
    } else if (mode === 'verify') {
      run('/api/auth/verify', { code }, finishNew);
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
          : mode === 'twofa'
            ? t.auth.twofa.promptTitle
            : t.auth.resetTitle;

  const needsCode = mode === 'verify' || mode === 'reset';
  const oauthNotes = t.auth.oauth as Record<string, string>;
  const shownError = error || (route.name === 'account' ? oauthNotes[route.param] || '' : '');

  return (
    <div className="auth">
      <form ref={form} className="auth-card" onSubmit={submit} noValidate>
        <h1>{title}</h1>
        {mode === 'verify' ? (
          <p className="muted">
            {t.auth.verifyBody} <strong dir="ltr">{email}</strong>
          </p>
        ) : null}
        {mode === 'forgot' ? <p className="muted">{t.auth.resetBody}</p> : null}
        {mode === 'twofa' ? <p className="muted">{t.auth.twofa.promptBody}</p> : null}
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

        {mode === 'twofa' ? (
          <label className="field">
            <span>{t.auth.twofa.promptLabel}</span>
            <input
              className="code-input"
              dir="ltr"
              value={second}
              onChange={(e) => setSecond(e.target.value.replace(/[^0-9a-fA-F-]/g, '').slice(0, 17))}
              autoComplete="one-time-code"
              autoFocus
            />
          </label>
        ) : (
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
        )}

        {mode === 'twofa' ? <CodeHelper app onCode={setSecond} /> : null}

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

        {needsCode ? <CodeHelper onCode={setCode} /> : null}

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
                    : mode === 'twofa'
                      ? t.auth.twofa.confirm
                      : t.auth.resetDone}
        </button>

        {needsCode ? (
          <button type="button" className="link" onClick={resend} disabled={busy}>
            {t.auth.resend}
          </button>
        ) : null}

        {mode === 'twofa' ? null : mode === 'signin' ? (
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
