import type { Lang } from '../types';

const locale = (lang: Lang): string => (lang === 'ar' ? 'ar-IQ-u-nu-latn' : 'en-GB');

const MARKS: Record<Lang, [string, string]> = { en: ['AM', 'PM'], ar: ['ص', 'م'] };

export const formatTime = (iso: string | null, lang: Lang, clock: '24' | '12'): string => {
  if (!iso) return '--:--';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  if (clock !== '12') return `${String(hours).padStart(2, '0')}:${minutes}`;
  const mark = MARKS[lang][hours < 12 ? 0 : 1];
  return `${hours % 12 || 12}:${minutes} ${mark}`;
};

export const formatLongDate = (iso: string | null, lang: Lang): string => {
  if (!iso) return '';
  return new Intl.DateTimeFormat(locale(lang), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(iso));
};

export const formatDate = (iso: string, lang: Lang): string =>
  new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(`${iso}T00:00:00`),
  );

export const dayKey = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const shiftDay = (date: Date, offset: number): Date => {
  const next = new Date(date);
  next.setDate(next.getDate() + offset);
  return next;
};

export const weekdayShort = (date: Date, lang: Lang): string =>
  new Intl.DateTimeFormat(locale(lang), { weekday: 'short' }).format(date);

export const dayNumber = (date: Date, lang: Lang): string =>
  new Intl.DateTimeFormat(locale(lang), { day: 'numeric' }).format(date);

export const localDayOf = (iso: string | null): string => (iso ? dayKey(new Date(iso)) : '');

export const countdown = (iso: string | null, now: number, lang: Lang): string | null => {
  if (!iso) return null;
  const diff = new Date(iso).getTime() - now;
  if (diff <= 0) return null;
  const minutes = Math.ceil(diff / 60000);
  const [value, unit] =
    minutes >= 1440
      ? [Math.floor(minutes / 1440), 'day']
      : minutes >= 60
        ? [Math.floor(minutes / 60), 'hour']
        : [minutes, 'minute'];
  return new Intl.NumberFormat(locale(lang), {
    style: 'unit',
    unit,
    unitDisplay: 'long',
  }).format(value);
};

export const formatStamp = (iso: string | null, lang: Lang, clock: '24' | '12'): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const day = dayKey(date);
  return `${formatDate(day, lang)} · ${formatTime(iso, lang, clock)}`;
};

const TAIL = /spots?\s*#\d+\s*[\u2013\u2014-]\s*#\d+/i;

export const cleanStory = (value: string): string => {
  const text = value || '';
  const cut = text.search(TAIL);
  return (cut >= 0 ? text.slice(0, cut) : text).trim();
};
