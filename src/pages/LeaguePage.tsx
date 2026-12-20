import { Crest } from '../components/Crest';
import { MatchRow } from '../components/MatchRow';
import { Empty, Failed, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { endpoint, useResource } from '../lib/resource';
import { href } from '../lib/router';
import type { LeagueData, TableRow } from '../types';

function Standings({ name, rows }: { name: string; rows: TableRow[] }) {
  const { t } = useApp();
  return (
    <div className="scroll-x">
      {name ? <h4 className="group-name">{name}</h4> : null}
      <table className="standings">
        <thead>
          <tr>
            <th>{t.league.rank}</th>
            <th className="left">{t.league.team}</th>
            <th>{t.league.played}</th>
            <th className="extra">{t.league.won}</th>
            <th className="extra">{t.league.drawn}</th>
            <th className="extra">{t.league.lost}</th>
            <th className="extra">{t.league.goals}</th>
            <th>{t.league.diff}</th>
            <th>{t.league.points}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.rank}-${row.teamId}`}>
              <td>{row.rank}</td>
              <td className="left">
                <a className="cell-team" href={href('team', String(row.teamId))}>
                  <Crest kind="team" id={row.teamId} name={row.team} size={20} />
                  {row.team}
                </a>
              </td>
              <td>{row.played}</td>
              <td className="extra">{row.won}</td>
              <td className="extra">{row.drawn}</td>
              <td className="extra">{row.lost}</td>
              <td className="extra" dir="ltr">
                {row.goals}
              </td>
              <td dir="ltr">{row.diff}</td>
              <td className="points">{row.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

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
