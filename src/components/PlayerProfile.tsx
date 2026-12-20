import { useEffect, useMemo } from 'react';
import { useApp } from '../i18n';
import { formatDate } from '../lib/format';
import { recall } from '../lib/players';
import { endpoint, useResource } from '../lib/resource';
import { href } from '../lib/router';
import type { PlayerProfile as Profile } from '../types';
import { Crest, Flag } from './Crest';
import { Icon } from './Icon';
import { MatchRow } from './MatchRow';
import { Empty, Failed, Loading } from './StatusView';

type Dict = ReturnType<typeof useApp>['t']['players'];

const roleLabel = (role: string, dict: Dict): string =>
  role === 'gk' || role === 'df' || role === 'mf' || role === 'fw' ? dict[role] : '';

export function PlayerProfile({ id }: { id: number }) {
  const { lang, t } = useApp();
  const url = useMemo(() => endpoint(`v1/player/${id}`, lang), [id, lang]);
  const { data, loading, failed, status, reload } = useResource<Profile>(url);
  const hit = recall(id);

  if (loading && !data) return <Loading />;
  if (failed && status !== 404) return <Failed onRetry={reload} status={status} />;

  const name = data?.name || hit?.name || '';
  if (!name) return <Empty text={t.players.missing} />;

  const team = data?.team || hit?.team || '';
  const teamId = data?.teamId || hit?.teamId || 0;
  const position = data?.position || hit?.position || roleLabel(data?.role || hit?.role || '', t.players);
  const countryId = data?.countryId || hit?.country || 0;
  const facts: { label: string; value: string }[] = [];
  const add = (label: string, value: string | number | null | undefined) => {
    if (value !== null && value !== undefined && String(value).trim() !== '') {
      facts.push({ label, value: String(value) });
    }
  };
  add(t.players.country, data?.country);
  add(t.players.age, data?.age || null);
  add(t.players.birth, data?.birth ? formatDate(data.birth, lang) : '');
  add(t.players.height, data?.height);
  add(t.players.weight, data?.weight);
  const foot = data?.foot || '';
  add(t.players.foot, foot === 'left' || foot === 'right' || foot === 'both' ? t.players[foot] : foot);
  add(t.players.value, data?.value);
  add(t.players.contract, data?.contract ? formatDate(data.contract, lang) : '');

  return (
    <article className="profile">
      <header className="profile-head">
        <span className="profile-photo">
          <Crest kind="player" id={id} name={name} size={132} source={640} />
        </span>
        <div className="profile-title">
          <h2>{name}</h2>
          <div className="profile-sub">
            {teamId ? (
              <a className="profile-club" href={href('team', String(teamId))}>
                <Crest kind="team" id={teamId} name={team} size={22} />
                {team ? <span>{team}</span> : null}
              </a>
            ) : team ? (
              <span>{team}</span>
            ) : null}
          </div>
          <div className="profile-sub">
            {position ? <span className="pill">{position}</span> : null}
            {data?.number !== null && data?.number !== undefined && data.number !== '' ? (
              <span className="pill" dir="ltr">
                #{data.number}
              </span>
            ) : null}
            {countryId ? (
              <span className="pill pill-flag">
                <Flag id={countryId} size={16} />
              </span>
            ) : null}
            <a
              className="pill pill-link"
              href={`/api/m/player/${id}?s=2160`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.players.photo}
            </a>
          </div>
        </div>
      </header>
      {facts.length > 0 ? (
        <section>
          <h3>{t.players.profile}</h3>
          <dl className="facts-grid">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {data && data.stats.length > 0 ? (
        <section>
          <h3>{t.players.stats}</h3>
          <dl className="facts-grid">
            {data.stats.map((stat, index) => (
              <div key={`${stat.label}-${index}`}>
                <dt>{stat.label}</dt>
                <dd dir="ltr">{stat.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {data?.next ? (
        <section>
          <h3>{t.players.nextMatch}</h3>
          <MatchRow game={data.next} selected={false} />
        </section>
      ) : null}
      {data && data.trophies.length > 0 ? (
        <section>
          <h3>{t.players.trophies}</h3>
          <dl className="facts-grid">
            {data.trophies.map((item, index) => (
              <div key={`${item.label}-${index}`}>
                <dt>{item.label}</dt>
                <dd dir="ltr">{item.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {!data || (facts.length === 0 && data.stats.length === 0 && data.trophies.length === 0) ? (
        <p className="muted profile-note">{t.players.missing}</p>
      ) : null}
    </article>
  );
}

export function PlayerSheet({ id, onClose }: { id: number; onClose: () => void }) {
  const { t } = useApp();
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [onClose]);
  return (
    <div className="sheet-back" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="sheet-close" onClick={onClose} aria-label={t.match.close}>
          <Icon name="close" size={18} />
        </button>
        <PlayerProfile id={id} />
      </div>
    </div>
  );
}
