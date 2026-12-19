import { SNOW_ART } from './season-art';

export type EffectId = 'auto' | 'snow' | 'rain' | 'confetti' | 'leaves' | 'fireflies' | 'off';
export type ActiveEffect = Exclude<EffectId, 'auto' | 'off'> | null;

export const EFFECTS: EffectId[] = ['auto', 'snow', 'rain', 'confetti', 'leaves', 'fireflies', 'off'];

export const isEffect = (value: unknown): value is EffectId =>
  EFFECTS.some((effect) => effect === value);

export const isWinter = (date: Date = new Date()): boolean => {
  const month = date.getMonth();
  return month === 11 || month <= 1;
};

export const snowArt = (date: Date = new Date()): string => (isWinter(date) ? SNOW_ART : '');

export function resolveEffect(choice: EffectId, date: Date = new Date()): ActiveEffect {
  if (choice === 'off') return null;
  if (choice !== 'auto') return choice;
  const month = date.getMonth();
  const day = date.getDate();
  if ((month === 11 && day >= 30) || (month === 0 && day <= 2)) return 'confetti';
  if (isWinter(date)) return 'snow';
  if (month >= 2 && month <= 4) return 'rain';
  if (month >= 8 && month <= 10) return 'leaves';
  return 'fireflies';
}

export function applySeasonIcon(date: Date = new Date()): void {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (link) link.href = isWinter(date) ? '/favicon-winter.svg' : '/favicon.svg';
}
