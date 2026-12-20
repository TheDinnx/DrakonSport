import type { Env } from './env';

const minutesOf = (offset: string): number => {
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(offset);
  if (!match) return 180;
  const total = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === '-' ? -total : total;
};

export const todayBit = (env: Env, now = Date.now()): number => {
  const shifted = new Date(now + minutesOf(env.SOURCE_UTC_OFFSET || '+03:00') * 60000);
  return 1 << shifted.getUTCDay();
};

export const VISIBLE_SQL = 'enabled = 1 AND (expires = 0 OR expires > ?) AND (days & ?) != 0';

export const visibleArgs = (env: Env): [number, number] => [
  Math.floor(Date.now() / 1000),
  todayBit(env),
];

export const ALL_DAYS = 127;
