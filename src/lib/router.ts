import { useMemo, useSyncExternalStore } from 'react';

export type RouteName =
  'scores' | 'players' | 'team' | 'league' | 'news' | 'watch' | 'settings' | 'account' | 'admin' | 'changelog';

export interface Route {
  name: RouteName;
  param: string;
}

const NAMES: RouteName[] = [
  'scores',
  'players',
  'team',
  'league',
  'news',
  'watch',
  'settings',
  'account',
  'admin',
  'changelog',
];

export const parseHash = (hash: string): Route => {
  const [name, param = ''] = hash.replace(/^#\/?/, '').split('/');
  const found = NAMES.find((item) => item === name);
  return { name: found || 'scores', param };
};

export const href = (name: RouteName, param = ''): string => `#/${name}${param ? `/${param}` : ''}`;

const subscribe = (notify: () => void): (() => void) => {
  window.addEventListener('hashchange', notify);
  window.addEventListener('popstate', notify);
  return () => {
    window.removeEventListener('hashchange', notify);
    window.removeEventListener('popstate', notify);
  };
};

const snapshot = (): string => window.location.hash;

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, snapshot, () => '');
  return useMemo(() => parseHash(hash), [hash]);
}

export const go = (name: RouteName, param = ''): void => {
  window.location.hash = href(name, param);
};
