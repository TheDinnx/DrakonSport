import type { PlayerHit } from '../types';

const seen = new Map<number, PlayerHit>();

export const remember = (hits: PlayerHit[]): void => {
  for (const hit of hits) seen.set(hit.id, hit);
};

export const recall = (id: number): PlayerHit | null => seen.get(id) ?? null;
