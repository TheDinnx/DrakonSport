import { useEffect } from 'react';
import { useApp } from '../i18n';
import { snapOf, toggleMatchFavorite, useFavorites } from '../lib/favorites';
import { clockText, COUNTDOWN_WINDOW, serverNow, useNow } from '../lib/clock';
import { formatTime } from '../lib/format';
import { href } from '../lib/router';
import type { Fixture } from '../types';
import { Crest } from './Crest';
import { Icon } from './Icon';

interface Props {
  game: Fixture;
  selected: boolean;
}

const fired = new Set<number>();

export function MatchRow({ game, selected }: Props) {
  const { lang, settings, t } = useApp();
  const startMs = game.start ? Date.parse(game.start) : 0;
  const waiting = game.status === 'scheduled' && startMs > 0;
  const near = waiting && startMs - serverNow() <= COUNTDOWN_WINDOW + 60000 && startMs - serverNow() > -600000;
  const now = useNow(near);
  const remaining = waiting ? startMs - now : Infinity;
  const counting = near && remaining > 0 && remaining <= COUNTDOWN_WINDOW;
  const started = near && remaining <= 0 && remaining > -600000;

  useEffect(() => {
    if (!started || fired.has(game.id)) return;
    fired.add(game.id);
    window.dispatchEvent(new Event('drakon:kickoff'));
  }, [started, game.id]);

  const favorites = useFavorites();
  const starred = favorites.matches.some((item) => item.id === game.id);
  const live = game.status === 'live';
  const done = game.status === 'finished';
  const showScore = game.status !== 'scheduled';
  const status = live
    ? game.clock
    : done
      ? t.scores.fullTime
      : counting
        ? clockText(remaining)
        : started
          ? t.scores.started
          : formatTime(game.start, lang, settings.clock);
  const leader =
    showScore && game.home.score !== null && game.away.score !== null
      ? Math.sign(game.home.score - game.away.score)
      : 0;

  return (
    <div className="match-wrap" data-starred={starred || undefined}>
    <a
      className="match"
      data-live={live}
      data-sport={game.sport}
      data-selected={selected}
      href={href('scores', String(game.id))}
      aria-current={selected ? 'true' : undefined}
    >
      <span className="match-time">
        <span
          className="match-status"
          data-live={live}
          data-counting={counting || started || undefined}
          dir={started ? undefined : 'ltr'}
        >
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
    <button
      type="button"
      className="star"
      aria-pressed={starred}
      aria-label={starred ? t.fav.remove : t.fav.add}
      onClick={() => toggleMatchFavorite(snapOf(game))}
    >
      <Icon name="star" size={18} />
    </button>
    </div>
  );
}
