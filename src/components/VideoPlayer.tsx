import Hls from 'hls.js';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../i18n';
import type { Channel } from '../types';

export function VideoPlayer({ channel }: { channel: Channel }) {
  const { t } = useApp();
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const controller = new AbortController();
    let hls: Hls | null = null;
    setError(false);

    const start = async () => {
      try {
        const response = await fetch(`/api/v1/play?id=${encodeURIComponent(channel.id)}`, {
          credentials: 'same-origin',
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('denied');
        const { url } = (await response.json()) as { url: string };
        if (Hls.isSupported()) {
          hls = new Hls({
            lowLatencyMode: true,
            liveSyncDurationCount: 3,
            liveMaxLatencyDurationCount: 8,
            maxBufferLength: 20,
            maxMaxBufferLength: 40,
            backBufferLength: 20,
            capLevelToPlayerSize: true,
            startLevel: -1,
            manifestLoadPolicy: {
              default: {
                maxTimeToFirstByteMs: 8000,
                maxLoadTimeMs: 20000,
                timeoutRetry: { maxNumRetry: 4, retryDelayMs: 500, maxRetryDelayMs: 4000 },
                errorRetry: { maxNumRetry: 4, retryDelayMs: 500, maxRetryDelayMs: 4000 },
              },
            },
          });
          hls.loadSource(url);
          hls.attachMedia(element);
          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (!data.fatal) return;
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls?.startLoad();
            else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls?.recoverMediaError();
            else setError(true);
          });
        } else if (element.canPlayType('application/vnd.apple.mpegurl')) {
          element.src = url;
        } else {
          setError(true);
        }
        element.play().catch(() => undefined);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    };

    start();
    return () => {
      controller.abort();
      hls?.destroy();
      element.removeAttribute('src');
      element.load();
    };
  }, [channel.id, attempt]);

  return (
    <div className="player">
      <video ref={video} controls playsInline />
      {error ? (
        <div className="player-error" role="alert">
          <span>{t.watch.error}</span>
          <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>
            {t.watch.retry}
          </button>
        </div>
      ) : null}
    </div>
  );
}
