import type { Lang } from '../types';
import { isHex, isTheme, type ThemeId } from './themes';

export interface Settings {
  lang: Lang;
  clock: '24' | '12';
  autoRefresh: boolean;
  theme: ThemeId;
  accent: string | null;
}

const KEY = 'drakon:settings';

const preferredLang = (): Lang =>
  typeof navigator !== 'undefined' && /^ar\b/i.test(navigator.language) ? 'ar' : 'en';

export const defaults = (): Settings => ({
  lang: preferredLang(),
  clock: '24',
  autoRefresh: true,
  theme: 'drakon',
  accent: null,
});

export function loadSettings(): Settings {
  const base = defaults();
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (stored && typeof stored === 'object') {
      return {
        lang: stored.lang === 'ar' ? 'ar' : 'en',
        clock: stored.clock === '12' ? '12' : '24',
        autoRefresh: stored.autoRefresh !== false,
        theme: isTheme(stored.theme) ? stored.theme : base.theme,
        accent: isHex(stored.accent) ? stored.accent : null,
      };
    }
  } catch {
    return base;
  }
  return base;
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    return;
  }
}
