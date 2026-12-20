import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { VideoPlayer } from '../components/VideoPlayer';
import { Empty, Loading } from '../components/StatusView';
import { useApp } from '../i18n';
import { useAuth } from '../lib/auth';
import {
  logoSrc,
  readPrefs,
  savePrefs,
  useChannels,
  type ChannelPayload,
} from '../lib/channels';
import { setChannelsFavorite, toggleChannelFavorite, useFavorites } from '../lib/favorites';
import { useResource } from '../lib/resource';
import { href, useRoute } from '../lib/router';
import type { Channel } from '../types';

const ROW = 60;

interface RowsProps {
  items: Channel[];
  activeId: string;
  selecting: boolean;
  picked: Set<string>;
  starred: Set<string>;
  onOpen: (channel: Channel) => void;
  onStar: (channel: Channel) => void;
}

function Rows({ items, activeId, selecting, picked, starred, onOpen, onStar }: RowsProps) {
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [height, setHeight] = useState(600);
  const frame = useRef(0);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    setHeight(element.clientHeight);
    const watcher = new ResizeObserver(() => setHeight(element.clientHeight));
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);

  const index = useMemo(() => items.findIndex((item) => item.id === activeId), [items, activeId]);

  useEffect(() => {
    const element = box.current;
    if (!element || index < 0) return;
    const y = index * ROW;
    if (y < element.scrollTop || y + ROW > element.scrollTop + element.clientHeight) {
      element.scrollTo({ top: Math.max(0, y - element.clientHeight / 2 + ROW / 2) });
    }
  }, [index, activeId]);

  const start = Math.max(0, Math.floor(top / ROW) - 6);
  const end = Math.min(items.length, Math.ceil((top + height) / ROW) + 6);

  return (
    <div
      ref={box}
      className="wt-scroll"
      onScroll={(event) => {
        const next = event.currentTarget.scrollTop;
        cancelAnimationFrame(frame.current);
        frame.current = requestAnimationFrame(() => setTop(next));
      }}
    >
      <div className="wt-space" style={{ height: items.length * ROW }}>
        {items.slice(start, end).map((channel, offset) => {
          const at = start + offset;
          const on = picked.has(channel.id);
          return (
            <div
              key={channel.id}
              className="wt-row"
              style={{ transform: `translateY(${at * ROW}px)` }}
              data-active={channel.id === activeId}
              data-picked={on}
            >
              <button type="button" className="wt-open" onClick={() => onOpen(channel)}>
                {selecting ? (
                  <span className="wt-check" data-on={on} aria-hidden="true">
                    {on ? <Icon name="check" size={14} /> : null}
                  </span>
                ) : null}
                <span className="wt-logo">
                  {channel.logo ? (
                    <img
                      src={logoSrc(channel.logo)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={(event) => {
                        event.currentTarget.style.visibility = 'hidden';
                      }}
                    />
                  ) : (
                    <b>{channel.name.trim().charAt(0).toUpperCase()}</b>
                  )}
                </span>
                <span className="wt-text">
                  <strong>{channel.name}</strong>
                  <small>
                    {[channel.group, channel.servers > 1 ? `${channel.servers}x` : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </span>
              </button>
              {selecting ? null : (
                <button
                  type="button"
                  className="star"
                  aria-pressed={starred.has(channel.id)}
                  onClick={() => onStar(channel)}
                >
                  <Icon name="star" size={18} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function WatchPage() {
  const { t } = useApp();
  const { user, ready } = useAuth();
  const route = useRoute();
  const favorites = useFavorites();
  const { data, loading } = useResource<ChannelPayload>(user ? '/api/v1/channels' : null);
  const channels = useChannels(data);
  const initial = useMemo(() => readPrefs(), []);
  const [activeId, setActiveId] = useState(route.param || initial.last);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState(initial.group);
  const [onlyFav, setOnlyFav] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const starred = useMemo(() => new Set(favorites.channels.map((item) => item.id)), [favorites]);

  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const channel of channels) counts.set(channel.group, (counts.get(channel.group) || 0) + 1);
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [channels]);

  const items = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return channels.filter((channel) => {
      if (group && channel.group !== group) return false;
      if (onlyFav && !starred.has(channel.id)) return false;
      if (!needle) return true;
      return channel.name.toLowerCase().includes(needle) || channel.group.toLowerCase().includes(needle);
    });
  }, [channels, group, onlyFav, query, starred]);

  useEffect(() => {
    if (!channels.length) return;
    if (!channels.some((channel) => channel.id === activeId)) setActiveId(channels[0].id);
  }, [channels, activeId]);

  useEffect(() => {
    if (activeId) savePrefs({ last: activeId });
  }, [activeId]);

  useEffect(() => {
    savePrefs({ group });
  }, [group]);

  useEffect(() => {
    if (group && channels.length && !channels.some((channel) => channel.group === group)) setGroup('');
  }, [channels, group]);

  const active = channels.find((channel) => channel.id === activeId) || channels[0];

  const step = useCallback(
    (delta: number) => {
      const list = items.length ? items : channels;
      if (!list.length) return;
      const at = list.findIndex((channel) => channel.id === activeId);
      const next = list[(at + delta + list.length) % list.length];
      setActiveId(next.id);
    },
    [items, channels, activeId],
  );

  const snap = (channel: Channel) => ({
    id: channel.id,
    name: channel.name,
    group: channel.group,
    logo: channel.logo,
  });

  const open = (channel: Channel) => {
    if (selecting) {
      setPicked((now) => {
        const next = new Set(now);
        if (next.has(channel.id)) next.delete(channel.id);
        else next.add(channel.id);
        return next;
      });
      return;
    }
    setActiveId(channel.id);
  };

  const applyPicked = (on: boolean) => {
    const chosen = channels.filter((channel) => picked.has(channel.id)).map(snap);
    if (chosen.length) setChannelsFavorite(chosen, on);
    setPicked(new Set());
    setSelecting(false);
  };

  if (!ready || (user && loading && !data)) return <Loading />;
  if (!user) {
    return (
      <div className="page">
        <h1 className="page-title">{t.watch.title}</h1>
        <div className="state">
          <strong>{t.auth.required}</strong>
          <a className="btn btn-primary" href={href('account')}>
            {t.auth.signIn}
          </a>
        </div>
      </div>
    );
  }
  if (!active) {
    return (
      <div className="page">
        <h1 className="page-title">{t.watch.title}</h1>
        <Empty text={t.watch.empty} hint={t.watch.emptyHint} />
      </div>
    );
  }

  return (
    <div className="wt" data-selecting={selecting}>
      <section className="wt-stage">
        <VideoPlayer
          key={active.id}
          channel={active}
          favorite={starred.has(active.id)}
          onFavorite={() => toggleChannelFavorite(snap(active))}
          onNext={() => step(1)}
          onPrevious={() => step(-1)}
        />
        <div className="wt-info">
          <h2>{active.name}</h2>
          <p className="muted">{active.group}</p>
          <p className="wt-hint">{t.watch.shortcuts}</p>
        </div>
      </section>

      <aside className="wt-side" aria-label={t.watch.title}>
        <div className="wt-tools">
          <label className="search">
            <Icon name="search" size={18} />
            <input
              type="search"
              value={query}
              placeholder={t.watch.search}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="wt-filter-row">
            <select
              className="wt-select"
              value={group}
              onChange={(event) => setGroup(event.target.value)}
              aria-label={t.watch.allGroups}
            >
              <option value="">{`${t.watch.allGroups} (${channels.length})`}</option>
              {groups.map(([name, count]) => (
                <option key={name} value={name}>
                  {`${name || '-'} (${count})`}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="chip"
              aria-pressed={onlyFav}
              onClick={() => setOnlyFav((value) => !value)}
            >
              <Icon name="star" size={15} />
              <span>{favorites.channels.length}</span>
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={selecting}
              onClick={() => {
                setSelecting((value) => !value);
                setPicked(new Set());
              }}
            >
              {selecting ? t.watch.done : t.watch.select}
            </button>
          </div>
          {selecting ? (
            <div className="wt-bulk">
              <strong>{t.watch.selected.replace('{n}', String(picked.size))}</strong>
              <div className="wt-bulk-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => setPicked(new Set(items.map((channel) => channel.id)))}
                >
                  {t.watch.selectAll}
                </button>
                <button type="button" className="btn" onClick={() => setPicked(new Set())}>
                  {t.watch.clearSelection}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={picked.size === 0}
                  onClick={() => applyPicked(true)}
                >
                  {t.watch.favoriteSelected}
                </button>
                <button type="button" className="btn" disabled={picked.size === 0} onClick={() => applyPicked(false)}>
                  {t.watch.unfavoriteSelected}
                </button>
              </div>
            </div>
          ) : (
            <small className="muted wt-count">{t.watch.count.replace('{n}', String(items.length))}</small>
          )}
        </div>
        {items.length === 0 ? (
          <Empty text={t.watch.noResults} />
        ) : (
          <Rows
            items={items}
            activeId={active.id}
            selecting={selecting}
            picked={picked}
            starred={starred}
            onOpen={open}
            onStar={(channel) => toggleChannelFavorite(snap(channel))}
          />
        )}
      </aside>
    </div>
  );
}
