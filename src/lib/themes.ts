export type ThemeId =
  | 'drakon'
  | 'ocean'
  | 'rose'
  | 'gold'
  | 'frost'
  | 'emerald'
  | 'sunset'
  | 'violet'
  | 'crimson'
  | 'royal'
  | 'mint'
  | 'lime'
  | 'aqua'
  | 'lava'
  | 'plum'
  | 'graphite'
  | 'latte'
  | 'sky'
  | 'chroma'
  | 'aurora'
  | 'neon'
  | 'ember'
  | 'tide'
  | 'nebula';

export interface ThemeInfo {
  id: ThemeId;
  base: string;
  accent: string;
  second: string;
  animated?: boolean;
  gradient?: string;
}

export const THEMES: ThemeInfo[] = [
  { id: 'drakon', base: '#0e1530', accent: '#35c9ff', second: '#ff4f87' },
  { id: 'ocean', base: '#082b40', accent: '#3fd8ff', second: '#ff7ab8' },
  { id: 'rose', base: '#27102f', accent: '#ff6fb5', second: '#8ab4ff' },
  { id: 'gold', base: '#111a44', accent: '#ffc83d', second: '#4fc3ff' },
  { id: 'frost', base: '#ffffff', accent: '#1f6bff', second: '#e0215f' },
  { id: 'emerald', base: '#07261d', accent: '#2be28a', second: '#ffd23f' },
  { id: 'sunset', base: '#2b1020', accent: '#ff8a3d', second: '#ff3d81' },
  { id: 'violet', base: '#1a1040', accent: '#a98bff', second: '#35e0c2' },
  { id: 'crimson', base: '#290b10', accent: '#ff4d5e', second: '#ffb347' },
  { id: 'royal', base: '#0c133a', accent: '#5b7cff', second: '#ff6ad5' },
  { id: 'mint', base: '#0a2128', accent: '#5df2c4', second: '#ffe08a' },
  { id: 'lime', base: '#151d08', accent: '#a3e635', second: '#35c9ff' },
  { id: 'aqua', base: '#072229', accent: '#22d3ee', second: '#fb7185' },
  { id: 'lava', base: '#240d08', accent: '#ff5a1f', second: '#ffd23f' },
  { id: 'plum', base: '#1f0a2c', accent: '#c26bff', second: '#5df2c4' },
  { id: 'graphite', base: '#131518', accent: '#e5e7eb', second: '#7dd3fc' },
  { id: 'latte', base: '#fffaf2', accent: '#b45309', second: '#0f766e' },
  { id: 'sky', base: '#ffffff', accent: '#0284c7', second: '#db2777' },
  {
    id: 'chroma',
    base: '#0e1530',
    accent: '#35c9ff',
    second: '#ff4f87',
    animated: true,
    gradient: 'conic-gradient(#35c9ff, #8a6bff, #ff4f87, #ffc83d, #35e0a1, #35c9ff)',
  },
  {
    id: 'aurora',
    base: '#0a0f24',
    accent: '#2be28a',
    second: '#8a6bff',
    animated: true,
    gradient: 'linear-gradient(135deg, #2be28a, #8a6bff)',
  },
  {
    id: 'neon',
    base: '#0a0f24',
    accent: '#ff3df2',
    second: '#35f0ff',
    animated: true,
    gradient: 'linear-gradient(135deg, #ff3df2, #35f0ff)',
  },
  {
    id: 'ember',
    base: '#0a0f24',
    accent: '#ff5a1f',
    second: '#ffc83d',
    animated: true,
    gradient: 'linear-gradient(135deg, #ff5a1f, #ffc83d)',
  },
  {
    id: 'tide',
    base: '#0a0f24',
    accent: '#22d3ee',
    second: '#3b6bff',
    animated: true,
    gradient: 'linear-gradient(135deg, #22d3ee, #3b6bff)',
  },
  {
    id: 'nebula',
    base: '#0a0f24',
    accent: '#8a6bff',
    second: '#ff4fd8',
    animated: true,
    gradient: 'linear-gradient(135deg, #8a6bff, #ff4fd8)',
  },
];

const LIGHT: ThemeId[] = ['frost', 'latte', 'sky'];

export const isTheme = (value: unknown): value is ThemeId =>
  THEMES.some((theme) => theme.id === value);

export const isHex = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

export function applyTheme(theme: ThemeId, accent: string | null): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  if (!isHex(accent)) {
    for (const name of ['--accent', '--accent-strong', '--accent-ink']) {
      root.style.removeProperty(name);
    }
    return;
  }
  root.style.setProperty('--accent', accent);
  root.style.setProperty(
    '--accent-strong',
    `color-mix(in srgb, ${accent} 70%, ${LIGHT.includes(theme) ? '#000' : '#fff'})`,
  );
  root.style.setProperty('--accent-ink', luminance(accent) > 0.35 ? '#04122a' : '#ffffff');
}
