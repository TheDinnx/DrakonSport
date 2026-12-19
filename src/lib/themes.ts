export type ThemeId =
  | 'drakon'
  | 'ocean'
  | 'rose'
  | 'gold'
  | 'frost'
  | 'emerald'
  | 'sunset'
  | 'violet'
  | 'chroma';

export interface ThemeInfo {
  id: ThemeId;
  base: string;
  accent: string;
  second: string;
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
  { id: 'chroma', base: '#0e1530', accent: '#35c9ff', second: '#ff4f87' },
];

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
    `color-mix(in srgb, ${accent} 70%, ${theme === 'frost' ? '#000' : '#fff'})`,
  );
  root.style.setProperty('--accent-ink', luminance(accent) > 0.35 ? '#04122a' : '#ffffff');
}
