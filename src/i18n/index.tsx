import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { applyTheme } from '../lib/themes';
import { loadSettings, saveSettings, type Settings } from '../lib/storage';
import type { Lang } from '../types';
import { ar } from './ar';
import { en, type Dictionary } from './en';

const dictionaries: Record<Lang, Dictionary> = { en, ar };

interface Context {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  t: Dictionary;
  lang: Lang;
}

const AppContext = createContext<Context | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(loadSettings);

  useEffect(() => {
    document.documentElement.lang = settings.lang;
    document.documentElement.dir = settings.lang === 'ar' ? 'rtl' : 'ltr';
    document.title = dictionaries[settings.lang].brand;
    applyTheme(settings.theme, settings.accent);
    saveSettings(settings);
  }, [settings]);

  const value = useMemo<Context>(
    () => ({
      settings,
      lang: settings.lang,
      t: dictionaries[settings.lang],
      update: (patch) => setSettings((prev) => ({ ...prev, ...patch })),
    }),
    [settings],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): Context {
  const context = useContext(AppContext);
  if (!context) throw new Error('missing provider');
  return context;
}
