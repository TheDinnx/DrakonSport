export interface Env {
  DB: D1Database;
  DATA_ORIGIN: string;
  MEDIA_ORIGIN: string;
  UPSTREAM_UA?: string;
  SOURCE_UTC_OFFSET?: string;
  SOURCE_TZ_ID?: string;
  SOURCE_COUNTRY_ID?: string;
  SESSION_PEPPER: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  ADMIN_GITHUB_LOGIN?: string;
  ADMIN_GITHUB_EMAIL?: string;
  DEV_PASSPHRASE?: string;
  VAULT_KEY?: string;
  BREVO_API_KEY?: string;
  MAIL_FROM?: string;
  MAIL_FROM_NAME?: string;
  DEV_ECHO_CODE?: string;
}

export type Lang = 'en' | 'ar';

const LANG_IDS: Record<Lang, number> = { en: 1, ar: 27 };

export const parseLang = (value: string | null): Lang => (value === 'ar' ? 'ar' : 'en');

export const baseQuery = (env: Env, lang: Lang): URLSearchParams =>
  new URLSearchParams({
    AppVersion: '1482',
    AppType: '2',
    StoreVersion: '1482',
    UserTestGroup: '64',
    theme: 'dark',
    athletesSupported: 'true',
    lang: String(LANG_IDS[lang]),
    tz: env.SOURCE_TZ_ID || '18',
    uc: env.SOURCE_COUNTRY_ID || '114',
  });
