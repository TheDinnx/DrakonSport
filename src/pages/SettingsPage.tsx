import { useApp } from '../i18n';
import { href } from '../lib/router';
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
  const patch = (value: Partial<SettingsShape>) => update(value);
  return (
    <div className="page narrow">
      <h1 className="page-title">{t.nav.settings}</h1>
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
      <div className="setting">
        <div>
          <h2>{t.settings.colors}</h2>
          <p className="muted">{t.settings.colorsHint}</p>
        </div>
        <div className="swatches" role="radiogroup" aria-label={t.settings.colors}>
          {THEMES.map((theme) => (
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
                style={{
                  background: `linear-gradient(135deg, ${theme.accent} 0 50%, ${theme.second} 50% 100%)`,
                }}
              />
              {t.themes[theme.id]}
            </button>
          ))}
        </div>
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
          <h2>{t.about.title}</h2>
          <p className="muted">
            {t.about.version} <span dir="ltr">{VERSION}</span>
          </p>
          <p className="muted">
            {t.about.developer}{' '}
            <a href="https://github.com/TheDinnx" target="_blank" rel="noopener noreferrer">
              MX
            </a>
          </p>
        </div>
        <a className="btn" href={href('changelog')}>
          {t.about.changelog}
        </a>
      </div>
    </div>
  );
}
