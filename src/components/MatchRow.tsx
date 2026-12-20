import { useApp } from '../i18n';
import { formatTime } from '../lib/format';
import { href } from '../lib/router';
import type { Fixture } from '../types';
import { Crest } from './Crest';
import { Icon } from './Icon';

interface Props {
  game: Fixture;
  selected: boolean;
}

export function MatchRow({ game, selected }: Props) {
  const { lang, settings, t } = useApp();
  const live = game.status === 'live';
  const done = game.status === 'finished';
  const showScore = game.status !== 'scheduled';
  const status = live
    ? game.clock
    : done
      ? t.scores.fullTime
      : formatTime(game.start, lang, settings.clock);
  const leader =
    showScore && game.home.score !== null && game.away.score !== null
      ? Math.sign(game.home.score - game.away.score)
      : 0;

  return (
    <a
      className="match"
      data-live={live}
      data-sport={game.sport}
      data-selected={selected}
      href={href('scores', String(game.id))}
      aria-current={selected ? 'true' : undefined}
    >
      <span className="match-time">
        <span className="match-status" data-live={live} dir="ltr">
          {status}
        </span>
        {game.channels.length > 0 ? (
          <span className="tv-mark" aria-label={t.scores.tv}>
            <Icon name="watch" size={14} />
          </span>
        ) : null}
      </span>
      <span className="match-teams">
        <span className="team" data-lead={leader > 0 || undefined}>
          <Crest kind="team" id={game.home.id} name={game.home.name} size={30} />
          <span className="team-name">{game.home.name}</span>
          <span className="team-score">{showScore ? (game.home.score ?? 0) : ''}</span>
        </span>
        <span className="team" data-lead={leader < 0 || undefined}>
          <Crest kind="team" id={game.away.id} name={game.away.name} size={30} />
          <span className="team-name">{game.away.name}</span>
          <span className="team-score">{showScore ? (game.away.score ?? 0) : ''}</span>
        </span>
      </span>
    </a>
  );
}
