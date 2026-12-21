import { StoryList } from '../components/NewsList';
import { useAuth } from '../lib/auth';
import { Avatar } from '../components/Avatar';
import { Icon, VersionLogo } from '../components/Icon';
import { useApp } from '../i18n';
import { useResource } from '../lib/resource';
import { logoSrc } from '../lib/channels';
import {
  clearFavorites,
  removeMatchFavorite,
  setChannelsFavorite,
  useFavorites,
} from '../lib/favorites';
import { href } from '../lib/router';
import { EFFECTS } from '../lib/season';
import { BACKDROPS, MOTIONS } from '../lib/storage';
import { THEMES } from '../lib/themes';
import { VERSION } from '../lib/version';
import type { Settings as SettingsShape } from '../lib/storage';

interface Option<T extends string | boolean> {
  value: T;
  label: string;
}

function Segmented<T extends string | boolean>({
  name,
  value,
  options,
  onChange,
}: {
  name: string;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={name}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsPage() {
  const { settings, update, t } = useApp();
  const { user } = useAuth();
  const patch = (value: Partial<SettingsShape>) => update(value);
  const favorites = useFavorites();
  const developer = useResource<{ name: string; login: string; bio: string; url: string; avatar: string | null }>('/api/v1/developer');
  const when = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat(settings.lang === 'ar' ? 'ar-IQ' : 'en-GB', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: settings.clock === '12',
        }).format(new Date(iso))
      : '';
  return (
    <div className="page narrow">
      <h1 className="page-title">{t.nav.settings}</h1>
      <a className="account-card" href={href('account')}>
        <Icon name="players" size={24} />
        <span>
          <strong>{user ? user.name : t.auth.signIn}</strong>
          {user ? <small dir="ltr">{user.email}</small> : null}
        </span>
        <Icon name="forward" size={18} />
      </a>
      <div className="setting">
        <div>
          <h2>{t.settings.language}</h2>
          <p className="muted">{t.settings.languageHint}</p>
        </div>
        <Segmented
          name={t.settings.language}
          value={settings.lang}
          options={[
            { value: 'en', label: 'English' },
            { value: 'ar', label: 'العربية' },
          ]}
          onChange={(lang) => patch({ lang })}
        />
      </div>
      <div className="setting">
        <div>
          <h2>{t.settings.clock}</h2>
        </div>
        <Segmented
          name={t.settings.clock}
          value={settings.clock}
          options={[
            { value: '24', label: t.settings.clock24 },
            { value: '12', label: t.settings.clock12 },
          ]}
          onChange={(clock) => patch({ clock })}
        />
      </div>
      <div className="setting">
        <div>
          <h2>{t.settings.refresh}</h2>
          <p className="muted">{t.settings.refreshHint}</p>
        </div>
        <Segmented
          name={t.settings.refresh}
          value={settings.autoRefresh}
          options={[
            { value: true, label: t.settings.on },
            { value: false, label: t.settings.off },
          ]}
          onChange={(autoRefresh) => patch({ autoRefresh })}
        />
      </div>
      <div className="setting setting-stack">
        <div>
          <h2>{t.settings.colors}</h2>
          <p className="muted">{t.settings.colorsHint}</p>
        </div>
        {[false, true].map((animated) => (
          <div key={String(animated)} className="swatch-group">
            <h3 className="swatch-title">{animated ? t.settings.themesAnimated : t.settings.themesStatic}</h3>
            <div className="swatches" role="radiogroup" aria-label={t.settings.colors}>
              {THEMES.filter((theme) => Boolean(theme.animated) === animated).map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  role="radio"
                  className="swatch"
                  aria-checked={settings.theme === theme.id}
                  onClick={() => patch({ theme: theme.id })}
                >
                  <span
                    className="swatch-dot"
                    data-animated={theme.animated || undefined}
                    style={{
                      background:
                        theme.gradient ||
                        `linear-gradient(135deg, ${theme.accent} 0 50%, ${theme.second} 50% 100%)`,
                    }}
                  />
                  <span className="swatch-name">{t.themes[theme.id]}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="setting">
        <div>
          <h2>{t.settings.accent}</h2>
          <p className="muted">{t.settings.accentHint}</p>
        </div>
        <div className="picker">
          <input
            type="color"
            aria-label={t.settings.accent}
            value={
              settings.accent ?? THEMES.find((x) => x.id === settings.theme)?.accent ?? '#35c9ff'
            }
            onChange={(event) => patch({ accent: event.target.value })}
          />
          {settings.accent ? (
            <button type="button" className="btn" onClick={() => patch({ accent: null })}>
              {t.settings.resetAccent}
            </button>
          ) : null}
        </div>
      </div>
      <div className="setting">
        <div>
          <h2>{t.settings.motion}</h2>
          <p className="muted">{t.settings.motionHint}</p>
        </div>
        <select
          className="select"
          aria-label={t.settings.motion}
          value={settings.motion}
          onChange={(event) => patch({ motion: event.target.value as SettingsShape['motion'] })}
        >
          {MOTIONS.map((id) => (
            <option key={id} value={id}>
              {t.motions[id]}
            </option>
          ))}
        </select>
      </div>
      <div className="setting">
        <div>
          <h2>{t.settings.backdrop}</h2>
          <p className="muted">{t.settings.backdropHint}</p>
        </div>
        <select
          className="select"
          aria-label={t.settings.backdrop}
          value={settings.backdrop}
          onChange={(event) => patch({ backdrop: event.target.value as SettingsShape['backdrop'] })}
        >
          {BACKDROPS.map((id) => (
            <option key={id} value={id}>
              {t.backdrops[id]}
            </option>
          ))}
        </select>
      </div>
      <div className="setting">
        <div>
          <h2>{t.settings.effects}</h2>
          <p className="muted">{t.settings.effectsHint}</p>
        </div>
        <select
          className="select"
          aria-label={t.settings.effects}
          value={settings.effect}
          onChange={(event) => patch({ effect: event.target.value as SettingsShape['effect'] })}
        >
          {EFFECTS.map((id) => (
            <option key={id} value={id}>
              {t.effects[id]}
            </option>
          ))}
        </select>
      </div>
      <section className="fav-section" id="favorites">
        <h2 className="fav-title">
          <Icon name="star" size={20} />
          <span>{t.fav.title}</span>
        </h2>
        <details className="fav-fold">
          <summary>
            <span>{t.fav.news}</span>
            <em>{favorites.news.length}</em>
            <Icon name="chevron" size={18} />
          </summary>
          <div className="fav-group">
            {favorites.news.length > 0 ? (
              <button type="button" className="btn saved-clear" onClick={() => clearFavorites('news')}>
                {t.fav.clear}
              </button>
            ) : (
              <p className="muted">{t.fav.noNews}</p>
            )}
            <StoryList items={favorites.news} lead={false} />
          </div>
        </details>
        <details className="fav-fold">
          <summary>
            <span>{t.fav.channels}</span>
            <em>{favorites.channels.length}</em>
            <Icon name="chevron" size={18} />
          </summary>
          <div className="fav-group">
            {favorites.channels.length > 0 ? (
              <button type="button" className="btn saved-clear" onClick={() => clearFavorites('channels')}>
                {t.fav.clear}
              </button>
            ) : null}
          {favorites.channels.length === 0 ? (
            <p className="muted">{t.fav.noChannels}</p>
          ) : (
            <ul className="fav-list">
              {favorites.channels.map((item) => (
                <li key={item.id} className="fav-item">
                  <a className="fav-link" href={href('watch', item.id)}>
                    {item.logo ? <img src={logoSrc(item.logo)} alt="" loading="lazy" /> : <span className="fav-dot" />}
                    <span>
                      <strong>{item.name}</strong>
                      {item.group ? <small>{item.group}</small> : null}
                    </span>
                  </a>
                  <button
                    type="button"
                    className="star"
                    aria-pressed="true"
                    aria-label={t.fav.remove}
                    onClick={() => setChannelsFavorite([item], false)}
                  >
                    <Icon name="star" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          </div>
        </details>
        {favorites.matches.length > 0 ? (
        <details className="fav-fold">
          <summary>
            <span>{t.fav.matches}</span>
            <em>{favorites.matches.length}</em>
            <Icon name="chevron" size={18} />
          </summary>
          <div className="fav-group">
            {favorites.matches.length > 0 ? (
              <button type="button" className="btn saved-clear" onClick={() => clearFavorites('matches')}>
                {t.fav.clear}
              </button>
            ) : null}
          {favorites.matches.length === 0 ? (
            <p className="muted">{t.fav.noMatches}</p>
          ) : (
            <ul className="fav-list">
              {favorites.matches.map((item) => (
                <li key={item.id} className="fav-item">
                  <a className="fav-link" href={href('scores', String(item.id))}>
                    <span className="fav-dot" />
                    <span>
                      <strong>
                        {item.home} - {item.away}
                      </strong>
                      <small>{[item.league, when(item.start)].filter(Boolean).join(' · ')}</small>
                    </span>
                  </a>
                  <button
                    type="button"
                    className="star"
                    aria-pressed="true"
                    aria-label={t.fav.remove}
                    onClick={() => removeMatchFavorite(item.id)}
                  >
                    <Icon name="star" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          </div>
        </details>
        ) : null}
      </section>
      <div className="setting">
        <div>
          <h2>{t.about.title}</h2>
          <a className="version-card" href={href('changelog')}>
            <div className="dev-ring">
              <VersionLogo size={86} />
            </div>
            <span>
              <small>{t.about.version}</small>
              <strong dir="ltr">{VERSION}</strong>
            </span>
            <em>{t.about.changelog}</em>
          </a>
          <div className="dev">
            {developer.data ? (
              <span className="dev-ring">
                <Avatar token={developer.data.avatar} name={developer.data.name || developer.data.login} />
              </span>
            ) : null}
            <div className="dev-info">
              <p className="muted">
                {t.about.developer}:{' '}
                <strong className="dev-name">
                  {developer.data?.name || (developer.data ? `@${developer.data.login}` : '...')}
                </strong>
              </p>
              {developer.data ? (
                <a
                  className="link"
                  href={developer.data.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  dir="ltr"
                >
                  @{developer.data.login}
                </a>
              ) : null}
              {developer.data?.bio ? <p className="muted dev-bio">{developer.data.bio}</p> : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
