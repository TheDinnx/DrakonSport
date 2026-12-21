import { useEffect, useState } from 'react';
import { useApp } from '../i18n';
import { post } from '../lib/auth';
import { CodeHelper } from './CodeHelper';
import { QrCode } from './QrCode';

const lookup = (table: Record<string, string>, code: string | undefined, fallback: string) =>
  table[code || ''] || fallback;

export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { t } = useApp();
  const [copied, setCopied] = useState(false);
  const joined = codes.join('\n');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(joined);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([joined], { type: 'text/plain' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'drakonsport-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="twofa">
      <h1>{t.auth.twofa.codesTitle}</h1>
      <p className="muted">{t.auth.twofa.codesBody}</p>
      <ul className="codes" dir="ltr">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="twofa-actions">
        <button type="button" className="btn" onClick={copy}>
          {copied ? t.auth.twofa.copied : t.auth.twofa.copy}
        </button>
        <button type="button" className="btn" onClick={download}>
          {t.auth.twofa.download}
        </button>
      </div>
      <button type="button" className="btn btn-primary btn-wide" onClick={onDone}>
        {t.auth.twofa.done}
      </button>
    </div>
  );
}

export function TwoFactorSetup({
  onDone,
  onSkip,
}: {
  onDone: () => void;
  onSkip: () => void;
}) {
  const { t } = useApp();
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const errors = t.auth.errors as Record<string, string>;

  useEffect(() => {
    let alive = true;
    post<{ secret?: string; uri?: string }>('/api/auth/2fa/setup', {})
      .then(({ status, data }) => {
        if (!alive) return;
        if (status === 200 && data.secret && data.uri) setSetup({ secret: data.secret, uri: data.uri });
        else setError(lookup(errors, data.error, errors.generic));
      })
      .catch(() => alive && setError(errors.generic));
    return () => {
      alive = false;
    };
  }, []);

  const enable = async () => {
    setBusy(true);
    setError('');
    try {
      const { status, data } = await post<{ codes?: string[] }>('/api/auth/2fa/enable', { code });
      if (status === 200 && data.codes) setCodes(data.codes);
      else setError(lookup(errors, data.error, errors.generic));
    } catch {
      setError(errors.generic);
    } finally {
      setBusy(false);
    }
  };

  if (codes) return <RecoveryCodes codes={codes} onDone={onDone} />;

  return (
    <div className="twofa">
      <h1>{t.auth.twofa.setupTitle}</h1>
      <p className="muted">{t.auth.twofa.setupBody}</p>
      {error ? (
        <div className="notice" data-tone="error" role="alert">
          {error}
        </div>
      ) : null}
      {setup ? (
        <>
          <p className="muted">{t.auth.twofa.scan}</p>
          <QrCode text={setup.uri} />
          <p className="muted">{t.auth.twofa.manual}</p>
          <code className="secret" dir="ltr">
            {setup.secret.match(/.{1,4}/g)?.join(' ')}
          </code>
          <a className="link" href={setup.uri}>
            {t.auth.twofa.openApp}
          </a>
          <label className="field">
            <span>{t.auth.twofa.enter}</span>
            <input
              className="code-input"
              dir="ltr"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
            />
          </label>
          <CodeHelper onCode={setCode} />
          <button
            type="button"
            className="btn btn-primary btn-wide"
            disabled={busy || code.length !== 6}
            onClick={enable}
          >
            {t.auth.twofa.enable}
          </button>
        </>
      ) : null}
      <button type="button" className="link" onClick={onSkip}>
        {t.auth.twofa.skip}
      </button>
    </div>
  );
}

export function TwoFactorPanel({
  enabled,
  recoveryLeft,
  onChange,
}: {
  enabled: boolean;
  recoveryLeft: number;
  onChange: () => void;
}) {
  const { t } = useApp();
  const [view, setView] = useState<'idle' | 'setup' | 'disable' | 'regen'>('idle');
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const errors = t.auth.errors as Record<string, string>;

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const path = view === 'disable' ? '/api/auth/2fa/disable' : '/api/auth/2fa/recovery';
      const { status, data } = await post<{ codes?: string[] }>(path, { code });
      if (status !== 200) {
        setError(lookup(errors, data.error, errors.generic));
      } else if (view === 'regen' && data.codes) {
        setCodes(data.codes);
        setCode('');
      } else {
        setView('idle');
        setCode('');
        onChange();
      }
    } catch {
      setError(errors.generic);
    } finally {
      setBusy(false);
    }
  };

  if (view === 'setup') {
    return (
      <TwoFactorSetup
        onDone={() => {
          setView('idle');
          onChange();
        }}
        onSkip={() => setView('idle')}
      />
    );
  }
  if (codes) {
    return (
      <RecoveryCodes
        codes={codes}
        onDone={() => {
          setCodes(null);
          setView('idle');
          onChange();
        }}
      />
    );
  }

  return (
    <div className="twofa-panel">
      <div className="notice" data-tone={enabled ? 'ok' : 'error'}>
        {enabled ? t.auth.twofa.statusOn : t.auth.twofa.warning}
      </div>
      {enabled ? (
        <p className="muted">
          {recoveryLeft} {t.auth.twofa.left}
        </p>
      ) : null}
      {view === 'disable' || view === 'regen' ? (
        <>
          {error ? (
            <div className="notice" data-tone="error" role="alert">
              {error}
            </div>
          ) : null}
          <label className="field">
            <span>{t.auth.twofa.askCode}</span>
            <input
              className="code-input"
              dir="ltr"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/[^0-9a-fA-F-]/g, '').slice(0, 17))}
              autoComplete="one-time-code"
            />
          </label>
          <CodeHelper app onCode={setCode} />
          <div className="twofa-actions">
            <button type="button" className="btn btn-primary" disabled={busy || !code} onClick={submit}>
              {t.auth.twofa.confirm}
            </button>
            <button type="button" className="btn" onClick={() => setView('idle')}>
              {t.auth.twofa.skip}
            </button>
          </div>
        </>
      ) : enabled ? (
        <div className="twofa-actions">
          <button type="button" className="btn" onClick={() => setView('regen')}>
            {t.auth.twofa.regenerate}
          </button>
          <button type="button" className="btn" onClick={() => setView('disable')}>
            {t.auth.twofa.turnOff}
          </button>
        </div>
      ) : (
        <button type="button" className="btn btn-primary btn-wide" onClick={() => setView('setup')}>
          {t.auth.twofa.turnOn}
        </button>
      )}
    </div>
  );
}
