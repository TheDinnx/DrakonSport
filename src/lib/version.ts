import changelog from '../data/changelog.json';
import type { Release } from '../types';

export const VERSION: string = __APP_VERSION__;

export const RELEASES = changelog as Release[];
