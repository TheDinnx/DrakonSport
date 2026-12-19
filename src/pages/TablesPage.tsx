import { useMemo } from 'react';
import { Crest } from '../components/Crest';
import { Empty, Failed, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { endpoint, useResource } from '../lib/resource';
import { dayKey, shiftDay } from '../lib/format';
import { href } from '../lib/router';
import type { Feed, TableRow } from '../types';

export function TablesPage({ selected }: { selected: string }) {
  const { lang, t } = useApp();
  const now = useMemo(() => new Date(), []);
  const today = useResource<Feed>(endpoint('v1/feed', lang, { day: dayKey(now) }));
  const next = useResource<Feed>(endpoint('v1/feed', lang, { day: dayKey(shiftDay(now, 1)) }));

  const leagues = useMemo(() => {
    const map = new Map<number, string>();
    for (const game of [...(today.data?.games ?? []), ...(next.data?.games ?? [])]) {
      if (game.leagueId && game.league) map.set(game.leagueId, game.league);
    }
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [today.data, next.data]);

  const first = leagues[0]?.id;
  const active = selected || (first ? String(first) : '');
  const table = useResource<{ rows: TableRow[] }>(
    active ? endpoint(`v1/table/${active}`, lang) : null,
  );

  const activeName = leagues.find((l) => String(l.id) === active)?.name || '';

  return (
    <div className="split-view">
      <nav className="index" aria-label={t.tables.league}>
        {today.loading && leagues.length === 0 ? <Loading /> : null}
        {leagues.map((league) => (
          <a
            key={league.id}
            href={href('tables', String(league.id))}
            aria-current={String(league.id) === active ? 'true' : undefined}
          >
            <Crest kind="league" id={league.id} name={league.name} size={22} />
            <span>{league.name}</span>
          </a>
        ))}
      </nav>
      <div className="record">
        {today.failed ? <Failed onRetry={today.reload} status={today.status} /> : null}
        {!active && !today.loading && !today.failed ? <Empty text={t.tables.pick} /> : null}
        {table.loading && !table.data ? <Loading /> : null}
        {table.failed ? <Failed onRetry={table.reload} status={table.status} /> : null}
        {table.data && table.data.rows.length === 0 ? <Empty text={t.tables.empty} /> : null}
        {table.data && table.data.rows.length > 0 ? (
          <>
            <h2 className="record-title">{activeName}</h2>
            <div className="scroll-x">
              <table className="standings">
                <thead>
                  <tr>
                    <th>{t.tables.rank}</th>
                    <th className="left">{t.tables.team}</th>
                    <th>{t.tables.played}</th>
                    <th className="extra">{t.tables.won}</th>
                    <th className="extra">{t.tables.drawn}</th>
                    <th className="extra">{t.tables.lost}</th>
                    <th className="extra">{t.tables.goals}</th>
                    <th>{t.tables.diff}</th>
                    <th>{t.tables.points}</th>
                  </tr>
                </thead>
                <tbody>
                  {table.data.rows.map((row) => (
                    <tr key={`${row.rank}-${row.teamId}`}>
                      <td>{row.rank}</td>
                      <td className="left">
                        <span className="cell-team">
                          <Crest kind="team" id={row.teamId} name={row.team} size={20} />
                          {row.team}
                        </span>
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
          </>
        ) : null}
      </div>
    </div>
  );
}
