import { useApp } from '../i18n';
import { href } from '../lib/router';
import type { TableRow } from '../types';
import { Crest } from './Crest';

export function Standings({ name, rows }: { name: string; rows: TableRow[] }) {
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
