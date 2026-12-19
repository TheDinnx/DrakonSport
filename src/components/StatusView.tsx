import { useApp } from '../i18n';

export function Loading() {
  const { t } = useApp();
  return (
    <div className="state" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{t.state.loading}</span>
    </div>
  );
}

export function Failed({ onRetry, status = 0 }: { onRetry: () => void; status?: number }) {
  const { t } = useApp();
  return (
    <div className="state" role="alert">
      <span>{status === 503 ? t.state.unconfigured : status === 502 ? t.state.upstream : t.state.failed}</span>
      <button type="button" className="btn" onClick={onRetry}>
        {t.state.retry}
      </button>
    </div>
  );
}

export function Empty({ text, hint }: { text: string; hint?: string }) {
  return (
    <div className="state">
      <strong>{text}</strong>
      {hint ? <span className="muted">{hint}</span> : null}
    </div>
  );
}
