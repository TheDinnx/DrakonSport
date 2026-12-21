import { useEffect, useRef, useState } from 'react';
import { useApp } from '../i18n';

const DIGITS = /^\d{3}\s?\d{3}$/;
const RECOVERY = /^[0-9a-fA-F]+(-[0-9a-fA-F]+)+$/;

export function CodeHelper({ onCode, app = false }: { onCode: (code: string) => void; app?: boolean }) {
  const { t } = useApp();
  const [missed, setMissed] = useState(false);
  const last = useRef('');
  const send = useRef(onCode);
  send.current = onCode;

  const paste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (DIGITS.test(text)) send.current(text.replace(/\s/g, ''));
      else if (app && text.length <= 17 && RECOVERY.test(text)) send.current(text);
      else return setMissed(true);
      setMissed(false);
    } catch {
      setMissed(true);
    }
  };

  useEffect(() => {
    const grab = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const permission = await navigator.permissions.query({ name: 'clipboard-read' as PermissionName });
        if (permission.state !== 'granted') return;
        const text = (await navigator.clipboard.readText()).trim();
        if (!DIGITS.test(text) || text === last.current) return;
        last.current = text;
        send.current(text.replace(/\s/g, ''));
      } catch {
        return;
      }
    };
    window.addEventListener('focus', grab);
    document.addEventListener('visibilitychange', grab);
    return () => {
      window.removeEventListener('focus', grab);
      document.removeEventListener('visibilitychange', grab);
    };
  }, []);

  return (
    <>
      <div className="twofa-actions">
        {app ? (
          <a className="btn" href="otpauth://">
            {t.auth.twofa.openApp}
          </a>
        ) : null}
        <button type="button" className="btn" onClick={paste}>
          {t.auth.twofa.paste}
        </button>
      </div>
      {missed ? (
        <small className="muted" role="status">
          {t.auth.twofa.noCode}
        </small>
      ) : null}
    </>
  );
}
