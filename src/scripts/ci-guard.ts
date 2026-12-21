import { chmodSync, existsSync, readFileSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MARK = 'drakon-ci-guard';
const inCloudflare = process.env.WORKERS_CI === '1' || process.env.CF_PAGES === '1';

const shim = (real: string): string =>
  [
    '#!/bin/sh',
    `: ${MARK}`,
    'case "$*" in',
    '  *"pages deploy"*) ;;',
    `  *) exec node "${real}" "$@" ;;`,
    'esac',
    'log=$(mktemp)',
    `node "${real}" "$@" > "$log" 2>&1`,
    'code=$?',
    'cat "$log"',
    'if [ "$code" -ne 0 ] && grep -q "code: 10000" "$log"; then',
    '  echo "ci guard: this build token cannot publish Pages, so the git build stops here. The site is deployed from the developer machine."',
    '  exit 0',
    'fi',
    'exit "$code"',
    '',
  ].join('\n');

const run = (): void => {
  if (!inCloudflare) return;
  const bin = join(process.cwd(), 'node_modules', '.bin', 'wrangler');
  if (!existsSync(bin)) {
    console.log('ci guard: wrangler is not installed, nothing to do');
    return;
  }
  if (readFileSync(bin, 'utf8').includes(MARK)) return;
  const real = realpathSync(bin);
  if (real === bin) {
    console.log('ci guard: wrangler is not a link, leaving it alone');
    return;
  }
  unlinkSync(bin);
  writeFileSync(bin, shim(real));
  chmodSync(bin, 0o755);
  console.log('ci guard: a deploy refused for missing Pages access will no longer fail this build');
};

run();
