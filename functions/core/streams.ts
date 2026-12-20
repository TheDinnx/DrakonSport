const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|\[.*\]|0\.0\.0\.0|127\..*|10\..*|192\.168\..*|169\.254\..*|172\.(1[6-9]|2\d|3[01])\..*)$/i;

export const publicTarget = (value: string): URL | null => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    if (PRIVATE_HOST.test(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
};

export const serverUrl = (row: { url: string; alt: string }, index: number): string => {
  let alt: { url?: string }[] = [];
  try {
    const parsed = JSON.parse(row.alt);
    if (Array.isArray(parsed)) alt = parsed;
  } catch {
    alt = [];
  }
  return [row.url, ...alt.map((entry) => entry.url || '')][index] || '';
};

export const ANY_TYPE = ['*', '*'].join('/');
