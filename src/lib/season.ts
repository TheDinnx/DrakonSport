import { SNOW_ART } from './season-art';

export const isWinter = (date: Date = new Date()): boolean => {
  const month = date.getMonth();
  return month === 11 || month <= 1;
};

export const snowArt = (date: Date = new Date()): string => (isWinter(date) ? SNOW_ART : '');

export function applySeasonIcon(date: Date = new Date()): void {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (link) link.href = isWinter(date) ? '/favicon-winter.svg' : '/favicon.svg';
}
