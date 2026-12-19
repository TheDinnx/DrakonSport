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

const page = (lang: Lang, lead: string, code: string): string => `<!doctype html>
<html dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><body style="margin:0;background:#080c1e;padding:32px 12px;font-family:Arial,sans-serif">
<table role="presentation" align="center" width="100%" style="max-width:440px;background:#0e1530;border:1px solid #243063;border-radius:14px">
<tr><td style="padding:28px;color:#eef3ff;text-align:center">
<p style="margin:0 0 6px;font-size:18px;font-weight:700">Drakon Sport</p>
<p style="margin:0 0 22px;color:#a9b7e0;font-size:14px">${lead}</p>
<p style="margin:0 0 22px;font-size:36px;font-weight:800;letter-spacing:10px;color:#35c9ff" dir="ltr">${code}</p>
<p style="margin:0;color:#7685b8;font-size:12px">10 min</p>
</td></tr></table></body></html>`;

export const mailReady = (env: Env): boolean =>
  Boolean(env.BREVO_API_KEY && env.MAIL_FROM) || env.DEV_ECHO_CODE === '1';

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
  if (!env.BREVO_API_KEY || !env.MAIL_FROM) return 'unset';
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
): Promise<boolean> {
  if (!env.BREVO_API_KEY || !env.MAIL_FROM) {
    if (env.DEV_ECHO_CODE === '1') {
      console.log(`code for ${to}: ${code}`);
      return true;
    }
    return false;
  }
  const copy = COPY[lang][purpose];
  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { email: env.MAIL_FROM, name: env.MAIL_FROM_NAME || 'Drakon Sport' },
        to: [{ email: to }],
        subject: copy.subject,
        htmlContent: page(lang, copy.lead, code),
        textContent: `${copy.lead}: ${code}`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok) {
      await record(env, 'ok');
      return true;
    }
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    console.log(`mail failed ${response.status}: ${detail}`);
    await record(env, `fail:${response.status}`);
    return false;
  } catch (error) {
    console.log(`mail failed: ${error instanceof Error ? error.message : 'network'}`);
    await record(env, 'fail:network');
    return false;
  }
}
