import { useEffect } from 'react';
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
import { TablesPage } from '../pages/TablesPage';
import { WatchPage } from '../pages/WatchPage';

const TABS: RouteName[] = ['scores', 'tables', 'news', 'watch', 'settings'];

export default function App() {
  const route = useRoute();
  const { t } = useApp();
  const { user } = useAuth();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.name]);

  return (
    <div className="app">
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
              aria-current={route.name === name ? 'page' : undefined}
              data-active={route.name === name ? 'true' : 'false'}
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
      <main className="main">
        {route.name === 'scores' ? <ScoresPage selected={route.param} /> : null}
        {route.name === 'tables' ? <TablesPage selected={route.param} /> : null}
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
