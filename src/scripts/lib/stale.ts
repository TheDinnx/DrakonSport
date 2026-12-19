import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const STALE = [
  'public/seasons',
  'functions/_shared',
  'functions/_lib',
  'functions/admin/ui.ts',
  'src/screens',
  'src/App.tsx',
  'src/components/Player.tsx',
  'src/components/State.tsx',
  'src/lib/api.ts',
  'src/styles/base.css',
  'src/styles/pages.css',
  'src/styles/shell.css',
  'package-lock.json',
  'navtest.mjs',
  '.dev.vars.example',
];

export function removeStale(root: string): string[] {
  const removed: string[] = [];
  for (const path of STALE) {
    const full = join(root, path);
    if (!existsSync(full)) continue;
    rmSync(full, { recursive: true, force: true });
    removed.push(path);
  }
  return removed;
}
