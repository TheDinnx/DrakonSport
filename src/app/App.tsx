import { useEffect, useRef } from 'react';
import { Backdrop } from '../components/Backdrop';
import { Effects } from '../components/Effects';
import { Icon, Mark } from '../components/Icon';
import { useApp } from '../i18n';
import { useAuth } from '../lib/auth';
import { href, useRoute, type RouteName } from '../lib/router';
import { NewsPage } from '../pages/NewsPage';
import { AccountPage } from '../pages/AccountPage';
import { ChangelogPage } from '../pages/ChangelogPage';
import { AdminPage } from '../pages/AdminPage';
import { ScoresPage } from '../pages/ScoresPage';
import { SettingsPage } from '../pages/SettingsPage';
import { LeaguePage } from '../pages/LeaguePage';
import { PlayersPage } from '../pages/PlayersPage';
import { TeamPage } from '../pages/TeamPage';
import { WatchPage } from '../pages/WatchPage';

const TABS = ['scores', 'players', 'news', 'watch', 'settings'] as const;
const ORDER: RouteName[] = [
  ...TABS, 'team',
  'league',
  'account',
  'admin',
  'changelog',
];
const SECTION: Partial<Record<RouteName, RouteName>> = { team: 'players', league: 'players' };

export default function App() {
  const route = useRoute();
  const { t, settings } = useApp();
  const { user } = useAuth();

  const last = useRef<RouteName>(route.name);
  const direction = useRef(1);
  if (last.current !== route.name) {
    direction.current = ORDER.indexOf(route.name) >= ORDER.indexOf(last.current) ? 1 : -1;
    last.current = route.name;
  }

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.name]);

  return (
    <div className="app">
      <Backdrop />
      <Effects />
      <header className="top">
        <a className="brand" href={href('scores')}>
          <Mark />
          <span>{t.brand}</span>
        </a>
        <nav className="nav" aria-label="Main">
          {TABS.map((name) => (
            <a
              key={name}
              href={href(name)}
              aria-current={(SECTION[route.name] || route.name) === name ? 'page' : undefined}
              data-active={(SECTION[route.name] || route.name) === name ? 'true' : 'false'}
            >
              <Icon name={name} size={18} />
              <span>{t.nav[name]}</span>
            </a>
          ))}
        </nav>
        <a className="account" href={href('account')}>
          <span>{user ? user.name.split(' ')[0] : t.auth.signIn}</span>
        </a>
      </header>
      <main
        key={route.name}
        className="main route"
        data-motion={settings.motion}
        data-dir={direction.current}
      >
        {route.name === 'scores' ? <ScoresPage selected={route.param} /> : null}
        {route.name === 'players' ? <PlayersPage selected={route.param} /> : null}
        {route.name === 'team' ? <TeamPage id={route.param} /> : null}
        {route.name === 'league' ? <LeaguePage id={route.param} /> : null}
        {route.name === 'news' ? <NewsPage /> : null}
        {route.name === 'watch' ? <WatchPage /> : null}
        {route.name === 'settings' ? <SettingsPage /> : null}
        {route.name === 'account' ? <AccountPage /> : null}
        {route.name === 'admin' ? <AdminPage status={route.param} /> : null}
        {route.name === 'changelog' ? <ChangelogPage /> : null}
      </main>
    </div>
  );
}
