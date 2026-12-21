import { useApp } from '../i18n';
import { formatDate } from '../lib/format';
import { RELEASES, VERSION } from '../lib/version';
import type { ChangeEntry, ChangeType } from '../types';

const ORDER: ChangeType[] = ['feat', 'fix', 'perf', 'refactor', 'style'];

function Line({ entry }: { entry: ChangeEntry }) {
  const { lang, t } = useApp();
  const arabic = lang === 'ar' && entry.ar;
  return (
    <li>
      {arabic ? null : <span className="log-scope">{entry.scope}</span>}
      <span>{arabic ? entry.ar : entry.text}</span>
      {entry.breaking ? <em className="log-flag">{t.changelog.breaking}</em> : null}
    </li>
  );
}

export function ChangelogPage() {
  const { lang, t } = useApp();
  return (
    <div className="page narrow">
      <h1 className="page-title">{t.changelog.title}</h1>
      <ol className="log">
        {RELEASES.map((release) => (
          <li key={release.version} className="log-release">
            <header>
              <h2>{release.version}</h2>
              {release.version === VERSION ? (
                <span className="log-tag">{t.changelog.current}</span>
              ) : null}
              <time dateTime={release.date}>{formatDate(release.date, lang)}</time>
            </header>
            {ORDER.map((type) => {
              const items = release.entries.filter((entry) => entry.type === type);
              if (items.length === 0) return null;
              return (
                <section key={type} data-type={type}>
                  <h3>{t.changelog.types[type]}</h3>
                  <ul>
                    {items.map((entry) => (
                      <Line key={entry.hash} entry={entry} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </li>
        ))}
      </ol>
    </div>
  );
}
