import { snowArt } from '../lib/season';
const PATHS: Record<string, string> = {
  scores: 'M4 6h16M4 12h16M4 18h10',
  players: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c0-3.8 3.6-6 8-6s8 2.2 8 6',
  news: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM9 9h6M9 13h6',
  watch: 'M4 5h16v11H4zM9 20h6M12 16v4M10 8.5v4l4-2z',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14.3 3h-4.6l-.4 2.6a7 7 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2 1.2l.4 2.6h4.6l.4-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M15 5l-7 7 7 7',
  forward: 'M9 5l7 7-7 7',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  chevron: 'M6 9l6 6 6-6',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  play: 'M8 5.14c0-.9 1-1.45 1.76-.96l10 6.36c.7.45.7 1.47 0 1.92l-10 6.36C9 19.31 8 18.76 8 17.86z',
  pause: 'M7.5 4.5h1a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-1A1.5 1.5 0 0 1 6 18V6a1.5 1.5 0 0 1 1.5-1.5zM15.5 4.5h1A1.5 1.5 0 0 1 18 6v12a1.5 1.5 0 0 1-1.5 1.5h-1A1.5 1.5 0 0 1 14 18V6a1.5 1.5 0 0 1 1.5-1.5z',
  prev: 'M6 5.5v13M19 6.3v11.4c0 .8-.9 1.3-1.6.8L9 12.8a1 1 0 0 1 0-1.6l8.4-5.7c.7-.5 1.6 0 1.6.8z',
  next: 'M18 5.5v13M5 6.3v11.4c0 .8.9 1.3 1.6.8l8.4-5.7a1 1 0 0 0 0-1.6L6.6 5.5C5.9 5 5 5.5 5 6.3z',
  star: 'M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.8l6-.8z',
  volume: 'M4 9.5v5h4l5 4v-13l-5 4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  'volume-low': 'M4 9.5v5h4l5 4v-13l-5 4zM16.5 9a4 4 0 0 1 0 6',
  mute: 'M4 9.5v5h4l5 4v-13l-5 4zM17 9.5l5 5M22 9.5l-5 5',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  shrink: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  zoom: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4M11 8.5v5M8.5 11h5',
  pip: 'M3 5h18v14H3zM12 12h7v5h-7z',
  server: 'M4 5h16v5H4zM4 14h16v5H4zM7.5 7.5h.01M7.5 16.5h.01',
  quality: 'M4 6h16M4 12h16M4 18h16M9 4v4M15 10v4M8 16v4',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v6M14 11v6',
  globe:
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z',
};

interface Props {
  name: keyof typeof PATHS | string;
  size?: number;
}

export function Icon({ name, size = 20 }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={['play', 'pause', 'prev', 'next'].includes(String(name)) ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name] || ''} />
    </svg>
  );
}

export function Mark({ size = 32 }: { size?: number }) {
  const art = snowArt();
  return (
    <svg width={size} height={size} viewBox="110 70 360 360" aria-hidden="true">
      <path
        d="M140 112H262C372 112 440 172 440 256S372 400 262 400H140ZM222 180V332H258C316 332 358 300 358 256S316 180 258 180Z"
        fillRule="evenodd"
        fill="#4cd0ff"
      />
      <g dangerouslySetInnerHTML={{ __html: art }} />
    </svg>
  );
}

export function GithubMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.15-1.11-1.46-1.11-1.46-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.35 1.08 2.92.83.09-.65.35-1.08.63-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02A9.5 9.5 0 0 1 12 6.84c.85 0 1.71.11 2.5.34 1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z" />
    </svg>
  );
}

export function GoogleMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.57-5.17 3.57-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </svg>
  );
}

export function GoogleWord() {
  return <span className="google-word">Google</span>;
}

const D_SHAPE =
  'M140 112H262C372 112 440 172 440 256S372 400 262 400H140ZM222 180V332H258C316 332 358 300 358 256S316 180 258 180Z';

export function VersionLogo({ size = 76 }: { size?: number }) {
  return (
    <svg className="vlogo" width={size} height={size} viewBox="50 16 480 480" aria-hidden="true">
      <defs>
        <linearGradient id="vl-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" className="vl-a" />
          <stop offset="1" className="vl-b" />
        </linearGradient>
        <linearGradient id="vl-shine" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id="vl-clip">
          <path d={D_SHAPE} clipRule="evenodd" />
        </clipPath>
      </defs>
      <circle className="vl-bg" cx="290" cy="256" r="204" />
      <circle className="vl-track" cx="290" cy="256" r="226" />
      <circle className="vl-ring" cx="290" cy="256" r="226" pathLength="100" />
      <g className="vl-mark">
        <path d={D_SHAPE} fillRule="evenodd" fill="url(#vl-fill)" />
        <g clipPath="url(#vl-clip)">
          <rect className="vl-shine" x="40" y="60" width="90" height="400" fill="url(#vl-shine)" />
        </g>
        <g dangerouslySetInnerHTML={{ __html: snowArt() }} />
      </g>
    </svg>
  );
}
