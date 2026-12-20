export interface SportOption {
  key: string;
  param: string;
}

export const SPORTS: SportOption[] = [
  { key: 'football', param: '1' },
  { key: 'basketball', param: '2' },
  { key: 'tennis', param: '3' },
  { key: 'handball', param: '4' },
  { key: 'americanFootball', param: '5' },
  { key: 'iceHockey', param: '6' },
  { key: 'baseball', param: '7' },
  { key: 'volleyball', param: '8' },
  { key: 'rugby', param: '10' },
  { key: 'all', param: 'all' },
];

const KEY = 'drakon:sport';

export const readSport = (): string => {
  try {
    const value = window.localStorage.getItem(KEY) || '1';
    return SPORTS.some((item) => item.param === value) ? value : '1';
  } catch {
    return '1';
  }
};

export const saveSport = (value: string): void => {
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    return;
  }
};

export const hasDraw = (sport: number): boolean => sport === 1;
