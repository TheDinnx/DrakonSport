import { Crest } from '../components/Crest';
import { Standings } from '../components/Standings';
import { MatchRow } from '../components/MatchRow';
import { Empty, Failed, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { endpoint, useResource } from '../lib/resource';
import type { LeagueData } from '../types';

export function LeaguePage({ id }: { id: string }) {
  const { lang, t } = useApp();
  const { data, loading, failed, status, reload } = useResource<LeagueData>(
    /^\d+$/.test(id) ? endpoint(`v1/league/${id}`, lang) : null,
  );
  if (loading && !data) return <Loading />;
  if (failed) return <Failed onRetry={reload} status={status} />;
  if (!data) return <Empty text={t.league.empty} />;
  const tables = data.groups.length > 0 ? data.groups : data.rows.length > 0 ? [{ name: '', rows: data.rows }] : [];

  return (
    <div className="page">
      <header className="profile-head hero">
        <span className="hero-crest">
          <Crest kind="league" id={data.id} name={data.name} size={72} source={256} />
        </span>
        <h1 className="page-title">{data.name}</h1>
      </header>
      <section className="block">
        <h3 className="group-title">{t.league.standings}</h3>
        {tables.length === 0 ? <Empty text={t.league.empty} /> : null}
        {tables.map((group) => (
          <Standings key={group.name} name={tables.length > 1 ? group.name : ''} rows={group.rows} />
        ))}
      </section>
      <section className="block">
        <h3 className="group-title">{t.league.fixtures}</h3>
        {data.games.length === 0 ? (
          <Empty text={t.league.noGames} />
        ) : (
          <div className="fixture-list">
            {data.games.map((game) => (
              <MatchRow key={game.id} game={game} selected={false} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
