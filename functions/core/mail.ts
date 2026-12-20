import type { Env, Lang } from './env';

export type Purpose = 'verify' | 'reset';

const COPY: Record<Lang, Record<Purpose, { subject: string; lead: string }>> = {
  en: {
    verify: {
      subject: 'Your Drakon Sport verification code',
      lead: 'Use this code to confirm your email',
    },
    reset: {
      subject: 'Your Drakon Sport password reset code',
      lead: 'Use this code to reset your password',
    },
  },
  ar: {
    verify: {
      subject: 'رمز التحقق الخاص بك في دراكون سبورت',
      lead: 'استخدم هذا الرمز لتأكيد بريدك الإلكتروني',
    },
    reset: {
      subject: 'رمز إعادة تعيين كلمة المرور في دراكون سبورت',
      lead: 'استخدم هذا الرمز لإعادة تعيين كلمة المرور',
    },
  },
};

const ENDPOINT = 'https://formsubmit.co/ajax/';

export const mailReady = (env: Env): boolean =>
  Boolean(env.ADMIN_GITHUB_EMAIL) || env.DEV_ECHO_CODE === '1';

const record = async (env: Env, value: string): Promise<void> => {
  try {
    await env.DB.prepare('INSERT OR REPLACE INTO vault_meta (key, value) VALUES (?, ?)')
      .bind('mail_status', value)
      .run();
  } catch {
    return;
  }
};

export async function mailStatus(env: Env): Promise<'unset' | 'untested' | 'ok' | 'failing'> {
  if (!env.ADMIN_GITHUB_EMAIL) return 'unset';
  try {
    const row = await env.DB.prepare('SELECT value FROM vault_meta WHERE key = ?')
      .bind('mail_status')
      .first<{ value: string }>();
    if (!row) return 'untested';
    return row.value === 'ok' ? 'ok' : 'failing';
  } catch {
    return 'untested';
  }
}

export async function sendCode(
  env: Env,
  to: string,
  code: string,
  purpose: Purpose,
  lang: Lang,
  site = '',
): Promise<boolean> {
  if (!env.ADMIN_GITHUB_EMAIL) {
    if (env.DEV_ECHO_CODE === '1') {
      console.log(`code for ${to}: ${code}`);
      return true;
    }
    return false;
  }
  const copy = COPY[lang][purpose];
  const line = `${copy.lead}: ${code}`;
  try {
    const response = await fetch(`${ENDPOINT}${encodeURIComponent(env.ADMIN_GITHUB_EMAIL)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(site ? { Origin: site, Referer: `${site}/` } : {}),
      },
      body: JSON.stringify({
        name: 'Drakon Sport',
        email: to,
        message: line,
        _subject: copy.subject,
        _autoresponse: line,
        _template: 'box',
        _captcha: 'false',
      }),
      signal: AbortSignal.timeout(10000),
    });
    const body = (await response.json().catch(() => ({}))) as { success?: unknown };
    if (response.ok && String(body.success) !== 'false') {
      await record(env, 'ok');
      return true;
    }
    console.log(`mail failed ${response.status}`);
    await record(env, `fail:${response.status}`);
    return false;
  } catch (error) {
    console.log(`mail failed: ${error instanceof Error ? error.message : 'network'}`);
    await record(env, 'fail:network');
    return false;
  }
}
