import Hls from 'hls.js';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboard,
  type PointerEvent as ReactPointer,
} from 'react';
import { useApp } from '../i18n';
import { logoSrc, readPrefs, savePrefs } from '../lib/channels';
import type { Channel, PlayServer } from '../types';
import { Icon } from './Icon';

interface Props {
  channel: Channel;
  favorite: boolean;
  onFavorite: () => void;
  onNext: () => void;
  onPrevious: () => void;
}

interface Plan {
  server: number;
  relay: boolean;
  nonce: number;
}

type Fit = 'fit' | 'fill' | 'stretch';
type Menu = '' | 'server' | 'quality' | 'zoom';

interface Health {
  state: 'checking' | 'up' | 'down';
  ms: number | null;
}

interface Level {
  index: number;
  label: string;
}

const BARS = 14;
const MAX_ZOOM = 4;
const meters = new WeakMap<HTMLMediaElement, { context: AudioContext; analyser: AnalyserNode }>();

const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

const fullscreenElement = (): Element | null =>
  document.fullscreenElement ||
  (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement ||
  null;

export function VideoPlayer({ channel, favorite, onFavorite, onNext, onPrevious }: Props) {
  const { t } = useApp();
  const saved = useMemo(() => readPrefs(), []);
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const meter = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimer = useRef(0);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ moved: 0, distance: 0, startZoom: 1 });

  const [servers, setServers] = useState<PlayServer[]>([]);
  const [plan, setPlan] = useState<Plan>({ server: 0, relay: false, nonce: 0 });
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(saved.volume);
  const [muted, setMuted] = useState(saved.muted);
  const [fit, setFit] = useState<Fit>(saved.fit);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [levels, setLevels] = useState<Level[]>([]);
  const [level, setLevel] = useState(-1);
  const [ui, setUi] = useState(true);
  const [menu, setMenu] = useState<Menu>('');
  const [full, setFull] = useState(false);
  const [metered, setMetered] = useState(false);
  const [health, setHealth] = useState<Record<number, Health>>({});
  const checked = useRef(0);

  const current = servers[plan.server];
  const mse = Boolean(current && (current.kind === 'ts' || (current.kind === 'hls' && Hls.isSupported())));
  const elementKey = `${channel.id}:${mse ? 'm' : 'n'}`;

  const wake = useCallback(() => {
    setUi(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setUi(false), 3400);
  }, []);

  useEffect(() => {
    wake();
    return () => window.clearTimeout(hideTimer.current);
  }, [wake]);

  useEffect(() => {
    const controller = new AbortController();
    setServers([]);
    setPlan({ server: 0, relay: false, nonce: 0 });
    setError(false);
    setNotice('');
    setBusy(true);
    setLevels([]);
    setLevel(-1);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    fetch(`/api/v1/play?id=${encodeURIComponent(channel.id)}`, {
      credentials: 'same-origin',
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error('denied');
        return response.json() as Promise<{ servers: PlayServer[] }>;
      })
      .then((body) => {
        if (!body.servers?.length) throw new Error('empty');
        setServers(body.servers);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setBusy(false);
          setError(true);
        }
      });
    return () => controller.abort();
  }, [channel.id]);

  const probe = useCallback(
    (list: PlayServer[]) => {
      if (list.length < 2) return;
      checked.current = Date.now();
      setHealth(Object.fromEntries(list.map((item) => [item.index, { state: 'checking', ms: null }])));
      list.forEach((item) => {
        fetch(`/api/v1/ping?id=${encodeURIComponent(channel.id)}&s=${item.index}`, {
          credentials: 'same-origin',
        })
          .then((response) =>
            response.ok
              ? (response.json() as Promise<{ ok?: boolean; ms?: number | null }>)
              : Promise.reject(new Error('ping')),
          )
          .then((body) => {
            setHealth((now) => ({
              ...now,
              [item.index]: { state: body.ok ? 'up' : 'down', ms: body.ok ? (body.ms ?? null) : null },
            }));
          })
          .catch(() => {
            setHealth((now) => ({ ...now, [item.index]: { state: 'down', ms: null } }));
          });
      });
    },
    [channel.id],
  );

  useEffect(() => {
    setHealth({});
    checked.current = 0;
  }, [channel.id]);

  useEffect(() => {
    if (servers.length > 1) probe(servers);
  }, [servers, probe]);

  useEffect(() => {
    if (!(busy || error) || health[plan.server]?.state !== 'down') return;
    if (Object.values(health).some((item) => item.state === 'checking')) return;
    const best = servers
      .filter((item) => health[item.index]?.state === 'up')
      .sort((x, y) => (health[x.index]?.ms ?? 1e9) - (health[y.index]?.ms ?? 1e9))[0];
    if (!best) return;
    setError(false);
    setNotice(t.watch.switching);
    setPlan((now) => ({ server: best.index, relay: false, nonce: now.nonce + 1 }));
  }, [health, busy, error, plan.server, servers, t]);

  const fail = useCallback(() => {
    setPlan((now) => {
      if (!servers[now.server]) return now;
      if (!now.relay && servers[now.server].url) return { ...now, relay: true, nonce: now.nonce + 1 };
      if (now.server + 1 < servers.length) {
        setNotice(t.watch.switching);
        return { server: now.server + 1, relay: false, nonce: now.nonce + 1 };
      }
      setError(true);
      setBusy(false);
      return now;
    });
  }, [servers, t]);

  useEffect(() => {
    const element = video.current;
    if (!element || !current) return;
    let disposed = false;
    let stopper: (() => void) | null = null;
    const source = plan.relay || !current.url ? current.relay : current.url;
    setError(false);
    setBusy(true);
    setPlaying(false);

    const watchdog = window.setTimeout(() => {
      if (!disposed && element.readyState < 3) fail();
    }, 22000);

    const begin = () => {
      element.muted = muted;
      element.volume = volume;
      const result = element.play();
      if (result) {
        result.catch((reason: unknown) => {
          if ((reason as { name?: string })?.name === 'NotAllowedError') {
            element.muted = true;
            setMuted(true);
            element.play().catch(() => undefined);
          }
        });
      }
    };

    const run = async () => {
      try {
        if (current.kind === 'hls' && Hls.isSupported()) {
          const hls = new Hls({
            enableWorker: true,
            lowLatencyMode: true,
            liveSyncDurationCount: 3,
            liveMaxLatencyDurationCount: 10,
            maxBufferLength: 30,
            maxMaxBufferLength: 60,
            backBufferLength: 30,
            capLevelToPlayerSize: true,
            startLevel: -1,
            manifestLoadPolicy: {
              default: {
                maxTimeToFirstByteMs: 10000,
                maxLoadTimeMs: 20000,
                timeoutRetry: { maxNumRetry: 3, retryDelayMs: 500, maxRetryDelayMs: 3000 },
                errorRetry: { maxNumRetry: 3, retryDelayMs: 500, maxRetryDelayMs: 3000 },
              },
            },
          });
          hlsRef.current = hls;
          hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
            setLevels(
              data.levels.map((item, index) => ({
                index,
                label: item.height ? `${item.height}p` : `${Math.round(item.bitrate / 1000)}k`,
              })),
            );
            begin();
          });
          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (!data.fatal || disposed) return;
            if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
            else fail();
          });
          hls.loadSource(source);
          hls.attachMedia(element);
          stopper = () => {
            hls.destroy();
            hlsRef.current = null;
          };
        } else if (current.kind === 'hls') {
          if (!element.canPlayType('application/vnd.apple.mpegurl')) return fail();
          element.src = source;
          begin();
          stopper = () => {
            element.removeAttribute('src');
            element.load();
          };
        } else if (current.kind === 'ts') {
          const loaded = (await import('mpegts.js')) as unknown as { default: any };
          const mpegts = loaded.default;
          if (disposed) return;
          if (!mpegts.getFeatureList().mseLivePlayback) return fail();
          const player = mpegts.createPlayer(
            { type: 'mpegts', isLive: true, url: source },
            {
              enableWorker: true,
              enableStashBuffer: true,
              stashInitialSize: 384,
              liveBufferLatencyChasing: true,
              liveBufferLatencyMaxLatency: 8,
              liveBufferLatencyMinRemain: 2,
              autoCleanupSourceBuffer: true,
              autoCleanupMaxBackwardDuration: 30,
              autoCleanupMinBackwardDuration: 15,
            },
          );
          player.on(mpegts.Events.ERROR, () => {
            if (!disposed) fail();
          });
          player.attachMediaElement(element);
          player.load();
          begin();
          stopper = () => {
            try {
              player.pause();
              player.unload();
              player.detachMediaElement();
              player.destroy();
            } catch {
              return;
            }
          };
        } else {
          element.src = source;
          begin();
          stopper = () => {
            element.removeAttribute('src');
            element.load();
          };
        }
      } catch {
        if (!disposed) fail();
      }
    };

    const onPlaying = () => {
      window.clearTimeout(watchdog);
      setBusy(false);
      setPlaying(true);
      setNotice('');
    };
    const onPause = () => setPlaying(false);
    const onWaiting = () => setBusy(true);
    const onCanPlay = () => setBusy(false);
    let stall = 0;
    const onStalled = () => {
      window.clearTimeout(stall);
      stall = window.setTimeout(() => {
        if (!disposed && element.readyState < 3 && !element.paused) fail();
      }, 25000);
    };
    const onProgress = () => window.clearTimeout(stall);
    const onError = () => {
      if (!disposed && element.error) fail();
    };

    element.addEventListener('playing', onPlaying);
    element.addEventListener('pause', onPause);
    element.addEventListener('waiting', onWaiting);
    element.addEventListener('canplay', onCanPlay);
    element.addEventListener('stalled', onStalled);
    element.addEventListener('timeupdate', onProgress);
    element.addEventListener('error', onError);
    run();

    return () => {
      disposed = true;
      window.clearTimeout(watchdog);
      window.clearTimeout(stall);
      element.removeEventListener('playing', onPlaying);
      element.removeEventListener('pause', onPause);
      element.removeEventListener('waiting', onWaiting);
      element.removeEventListener('canplay', onCanPlay);
      element.removeEventListener('stalled', onStalled);
      element.removeEventListener('timeupdate', onProgress);
      element.removeEventListener('error', onError);
      stopper?.();
    };
  }, [servers, plan, mse, current, fail]);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    element.volume = volume;
    element.muted = muted;
    savePrefs({ volume, muted });
  }, [volume, muted, elementKey]);

  useEffect(() => {
    savePrefs({ fit });
  }, [fit]);

  useEffect(() => {
    const element = video.current;
    if (!element || !playing || !mse) {
      setMetered(false);
      return;
    }
    let frame = 0;
    let last = 0;
    try {
      let entry = meters.get(element);
      if (!entry) {
        const Context =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Context) return;
        const context = new Context();
        const analyser = context.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.78;
        context.createMediaElementSource(element).connect(analyser);
        analyser.connect(context.destination);
        entry = { context, analyser };
        meters.set(element, entry);
      }
      if (entry.context.state === 'suspended') entry.context.resume().catch(() => undefined);
      const { analyser } = entry;
      const data = new Uint8Array(analyser.frequencyBinCount);
      setMetered(true);
      const draw = (time: number) => {
        frame = requestAnimationFrame(draw);
        if (time - last < 50 || !meter.current) return;
        last = time;
        analyser.getByteFrequencyData(data);
        const bars = meter.current.children;
        const per = Math.max(1, Math.floor(data.length / 2 / BARS));
        for (let index = 0; index < bars.length; index += 1) {
          let sum = 0;
          for (let step = 0; step < per; step += 1) sum += data[index * per + step] || 0;
          const level = clamp(sum / per / 255, 0, 1);
          (bars[index] as HTMLElement).style.setProperty('--lv', level.toFixed(2));
        }
      };
      frame = requestAnimationFrame(draw);
    } catch {
      setMetered(false);
    }
    return () => cancelAnimationFrame(frame);
  }, [playing, mse, elementKey]);

  useEffect(() => {
    const change = () => setFull(Boolean(fullscreenElement()));
    document.addEventListener('fullscreenchange', change);
    document.addEventListener('webkitfullscreenchange', change);
    return () => {
      document.removeEventListener('fullscreenchange', change);
      document.removeEventListener('webkitfullscreenchange', change);
    };
  }, []);

  const toggleFull = useCallback(() => {
    const host = box.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null;
    const element = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (fullscreenElement()) {
      const doc = document as Document & { webkitExitFullscreen?: () => void };
      if (document.exitFullscreen) document.exitFullscreen().catch(() => undefined);
      else doc.webkitExitFullscreen?.();
      return;
    }
    if (host?.requestFullscreen) host.requestFullscreen().catch(() => undefined);
    else if (host?.webkitRequestFullscreen) host.webkitRequestFullscreen();
    else element?.webkitEnterFullscreen?.();
  }, []);

  const togglePlay = useCallback(() => {
    const element = video.current;
    if (!element) return;
    if (element.paused) element.play().catch(() => undefined);
    else element.pause();
  }, []);

  const togglePip = useCallback(() => {
    const element = video.current as
      | (HTMLVideoElement & { webkitSetPresentationMode?: (mode: string) => void })
      | null;
    if (!element) return;
    if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => undefined);
    else if (document.pictureInPictureEnabled) element.requestPictureInPicture().catch(() => undefined);
    else element.webkitSetPresentationMode?.('picture-in-picture');
  }, []);

  const goLive = useCallback(() => {
    const element = video.current;
    if (!element) return;
    const hls = hlsRef.current;
    if (hls && hls.liveSyncPosition) element.currentTime = hls.liveSyncPosition;
    else if (element.seekable.length) element.currentTime = element.seekable.end(element.seekable.length - 1);
    element.play().catch(() => undefined);
  }, []);

  const adjustVolume = useCallback((delta: number) => {
    setMuted(false);
    setVolume((value) => clamp(Math.round((value + delta) * 100) / 100, 0, 1));
  }, []);

  const setZoomed = useCallback((next: number) => {
    const value = clamp(next, 1, MAX_ZOOM);
    setZoom(value);
    if (value === 1) setPan({ x: 0, y: 0 });
  }, []);

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setFit('fit');
  }, []);

  const pick = (index: number) => {
    setMenu('');
    setNotice('');
    setPlan((now) => ({ server: index, relay: false, nonce: now.nonce + 1 }));
  };

  const pickLevel = (index: number) => {
    setLevel(index);
    setMenu('');
    if (hlsRef.current) hlsRef.current.currentLevel = index;
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      let handled = true;
      if (key === ' ' || key === 'k') togglePlay();
      else if (key === 'm') setMuted((value) => !value);
      else if (key === 'f') toggleFull();
      else if (key === 'arrowup') adjustVolume(0.05);
      else if (key === 'arrowdown') adjustVolume(-0.05);
      else if (key === '+' || key === '=') setZoomed(zoom + 0.25);
      else if (key === '-') setZoomed(zoom - 0.25);
      else if (key === '0') resetView();
      else if (key === 'n') onNext();
      else if (key === 'p') onPrevious();
      else if (key === 'l') goLive();
      else if (key === 'i') togglePip();
      else handled = false;
      if (handled) {
        event.preventDefault();
        wake();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, toggleFull, adjustVolume, setZoomed, zoom, resetView, onNext, onPrevious, goLive, togglePip, wake]);

  useEffect(() => {
    const host = stage.current?.parentElement;
    if (!host) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !full) return;
      event.preventDefault();
      setZoomed(zoom + (event.deltaY < 0 ? 0.2 : -0.2));
    };
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => host.removeEventListener('wheel', onWheel);
  }, [zoom, full, setZoomed]);

  const down = (event: ReactPointer<HTMLDivElement>) => {
    wake();
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    gesture.current.moved = 0;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current.distance = Math.hypot(a.x - b.x, a.y - b.y);
      gesture.current.startZoom = zoom;
    }
    (event.currentTarget as HTMLDivElement).setPointerCapture?.(event.pointerId);
  };

  const move = (event: ReactPointer<HTMLDivElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) {
      wake();
      return;
    }
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    gesture.current.moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (gesture.current.distance > 0) {
        setZoomed(gesture.current.startZoom * (distance / gesture.current.distance));
      }
      return;
    }
    if (zoom > 1 && box.current) {
      const limitX = (box.current.clientWidth * (zoom - 1)) / 2;
      const limitY = (box.current.clientHeight * (zoom - 1)) / 2;
      setPan((now) => ({
        x: clamp(now.x + dx, -limitX, limitX),
        y: clamp(now.y + dy, -limitY, limitY),
      }));
    }
  };

  const up = (event: ReactPointer<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (gesture.current.moved < 8 && pointers.current.size === 0) {
      setMenu('');
      if (event.pointerType === 'mouse') togglePlay();
      else if (ui) setUi(false);
      else wake();
    }
  };

  const keyHandler = (event: ReactKeyboard<HTMLDivElement>) => {
    if (event.key === 'Escape') setMenu('');
  };

  const stageStyle: CSSProperties = {
    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
  };

  const live = Boolean(current && current.kind !== 'file');
  const volumeLevel = muted ? 0 : volume;
  const serverLabel = (server: PlayServer) =>
    server.name || t.watch.serverN.replace('{n}', String(server.index + 1));
  const days = channel.expires ? Math.ceil((channel.expires * 1000 - Date.now()) / 86400000) : 0;

  return (
    <div
      ref={box}
      className="pl"
      data-ui={ui || !playing || Boolean(menu)}
      data-full={full}
      data-fit={fit}
      data-busy={busy}
      data-grab={zoom > 1}
      tabIndex={0}
      onKeyDown={keyHandler}
      onDoubleClick={toggleFull}
    >
      <div
        className="pl-hit"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <div ref={stage} className="pl-stage" style={stageStyle}>
          <video key={elementKey} ref={video} playsInline preload="auto" />
        </div>
      </div>

      {channel.logo ? (
        <img className="pl-mark" src={logoSrc(channel.logo)} alt="" referrerPolicy="no-referrer" />
      ) : null}

      {busy && !error ? (
        <div className="pl-busy" aria-live="polite">
          <span className="pl-ring" />
          <small>{notice || t.watch.loading}</small>
        </div>
      ) : null}

      {!playing && !busy && !error ? (
        <button type="button" className="pl-big" onClick={togglePlay} aria-label={t.watch.play}>
          <Icon name="play" size={34} />
        </button>
      ) : null}

      {error ? (
        <div className="pl-error" role="alert">
          <strong>{t.watch.error}</strong>
          <div className="pl-error-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setError(false);
                setBusy(true);
                if (servers.length) setPlan({ server: 0, relay: false, nonce: plan.nonce + 1 });
                else setPlan((now) => ({ ...now, nonce: now.nonce + 1 }));
              }}
            >
              {t.watch.retry}
            </button>
            {servers.length > 1 ? (
              <button type="button" className="btn" onClick={() => setMenu('server')}>
                {t.watch.servers}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="pl-top">
        <div className="pl-title">
          <strong>{channel.name}</strong>
          <small>
            {[channel.group, servers.length > 1 && current ? serverLabel(current) : '']
              .filter(Boolean)
              .join(' · ')}
          </small>
        </div>
        <div className="pl-top-actions">
          {days > 0 && days <= 7 ? (
            <span className="pl-pill" data-tone="warn">
              {days === 1 ? t.watch.expiresToday : t.watch.expiresIn.replace('{days}', String(days))}
            </span>
          ) : null}
          {live ? (
            <button type="button" className="pl-pill pl-live" onClick={goLive} title={t.watch.goLive}>
              {t.watch.live}
            </button>
          ) : null}
          <button
            type="button"
            className="pl-icon"
            aria-pressed={favorite}
            onClick={onFavorite}
            aria-label={favorite ? t.watch.removeFavorite : t.watch.addFavorite}
          >
            <Icon name="star" size={20} />
          </button>
        </div>
      </div>

      <div className="pl-bar">
        <div className="pl-row">
          <button type="button" className="pl-icon" onClick={onPrevious} aria-label={t.watch.previous}>
            <Icon name="prev" size={20} />
          </button>
          <button
            type="button"
            className="pl-icon pl-main"
            onClick={togglePlay}
            aria-label={playing ? t.watch.pause : t.watch.play}
          >
            <Icon name={playing ? 'pause' : 'play'} size={22} />
          </button>
          <button type="button" className="pl-icon" onClick={onNext} aria-label={t.watch.next}>
            <Icon name="next" size={20} />
          </button>

          <div className="pl-volume">
            <button
              type="button"
              className="pl-icon"
              onClick={() => setMuted((value) => !value)}
              aria-label={muted ? t.watch.unmute : t.watch.mute}
            >
              <Icon name={volumeLevel === 0 ? 'mute' : volumeLevel < 0.5 ? 'volume-low' : 'volume'} size={20} />
            </button>
            <input
              className="pl-range"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volumeLevel}
              dir="ltr"
              style={{ '--fill': `${Math.round(volumeLevel * 100)}%` } as CSSProperties}
              onChange={(event) => {
                setMuted(false);
                setVolume(Number(event.target.value));
              }}
              aria-label={t.watch.volume}
            />
            <span className="pl-percent" dir="ltr">
              {Math.round(volumeLevel * 100)}
            </span>
            <div ref={meter} className="pl-meter" data-on={metered} aria-hidden="true">
              {Array.from({ length: BARS }, (_, index) => (
                <i key={index} />
              ))}
            </div>
          </div>

          <span className="pl-gap" />

          {levels.length > 1 ? (
            <div className="pl-menu-host">
              <button
                type="button"
                className="pl-chip"
                aria-expanded={menu === 'quality'}
                onClick={() => setMenu(menu === 'quality' ? '' : 'quality')}
              >
                <Icon name="quality" size={18} />
                <span>{level < 0 ? t.watch.auto : levels.find((item) => item.index === level)?.label}</span>
              </button>
              {menu === 'quality' ? (
                <div className="pl-menu" role="menu">
                  <h4>{t.watch.quality}</h4>
                  <button type="button" role="menuitemradio" aria-checked={level < 0} onClick={() => pickLevel(-1)}>
                    {t.watch.auto}
                  </button>
                  {[...levels].reverse().map((item) => (
                    <button
                      key={item.index}
                      type="button"
                      role="menuitemradio"
                      aria-checked={level === item.index}
                      onClick={() => pickLevel(item.index)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {servers.length > 1 ? (
            <div className="pl-menu-host">
              <button
                type="button"
                className="pl-chip"
                aria-expanded={menu === 'server'}
                onClick={() => {
                  if (menu !== 'server' && Date.now() - checked.current > 15000) probe(servers);
                  setMenu(menu === 'server' ? '' : 'server');
                }}
              >
                <Icon name="server" size={18} />
                <i
                  className="pl-dot"
                  data-state={health[plan.server]?.state || 'checking'}
                  data-slow={(health[plan.server]?.ms ?? 0) > 900 || undefined}
                  data-mid={(health[plan.server]?.ms ?? 0) > 300 || undefined}
                />
                <span>{current ? serverLabel(current) : t.watch.servers}</span>
              </button>
              {menu === 'server' ? (
                <div className="pl-menu" role="menu">
                  <h4>{t.watch.servers}</h4>
                  {servers.map((server) => {
                    const item = health[server.index];
                    return (
                      <button
                        key={server.index}
                        type="button"
                        role="menuitemradio"
                        aria-checked={plan.server === server.index}
                        onClick={() => pick(server.index)}
                      >
                        <span className="pl-srv">
                          <i className="pl-dot" data-state={item?.state || 'checking'} data-slow={(item?.ms ?? 0) > 900 || undefined} data-mid={(item?.ms ?? 0) > 300 || undefined} />
                          <span>{serverLabel(server)}</span>
                        </span>
                        <small className="pl-ms" dir="ltr">
                          {!item || item.state === 'checking'
                            ? t.watch.checking
                            : item.state === 'up'
                              ? `${item.ms ?? 0} ms`
                              : t.watch.offline}
                        </small>
                      </button>
                    );
                  })}
                  <button type="button" className="pl-reset" onClick={() => probe(servers)}>
                    {t.watch.recheck}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="pl-menu-host">
            <button
              type="button"
              className="pl-chip"
              aria-expanded={menu === 'zoom'}
              onClick={() => setMenu(menu === 'zoom' ? '' : 'zoom')}
            >
              <Icon name="zoom" size={18} />
              <span dir="ltr">{zoom === 1 ? t.watch[fit] : `${zoom.toFixed(2).replace(/\.?0+$/, '')}x`}</span>
            </button>
            {menu === 'zoom' ? (
              <div className="pl-menu pl-zoom" role="menu">
                <h4>{t.watch.zoom}</h4>
                <div className="pl-fits">
                  {(['fit', 'fill', 'stretch'] as Fit[]).map((item) => (
                    <button
                      key={item}
                      type="button"
                      role="menuitemradio"
                      aria-checked={fit === item}
                      onClick={() => setFit(item)}
                    >
                      {t.watch[item]}
                    </button>
                  ))}
                </div>
                <label className="pl-zoom-row">
                  <input
                    className="pl-range"
                    type="range"
                    min={1}
                    max={MAX_ZOOM}
                    step={0.05}
                    dir="ltr"
                    value={zoom}
                    style={{ '--fill': `${((zoom - 1) / (MAX_ZOOM - 1)) * 100}%` } as CSSProperties}
                    onChange={(event) => setZoomed(Number(event.target.value))}
                    aria-label={t.watch.zoom}
                  />
                  <span dir="ltr">{zoom.toFixed(2).replace(/\.?0+$/, '')}x</span>
                </label>
                <button type="button" className="pl-reset" onClick={resetView}>
                  {t.watch.zoomReset}
                </button>
              </div>
            ) : null}
          </div>

          <button type="button" className="pl-icon pl-pip" onClick={togglePip} aria-label={t.watch.pip}>
            <Icon name="pip" size={20} />
          </button>
          <button
            type="button"
            className="pl-icon"
            onClick={toggleFull}
            aria-label={full ? t.watch.exitFullscreen : t.watch.fullscreen}
          >
            <Icon name={full ? 'shrink' : 'expand'} size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
