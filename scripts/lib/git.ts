import { execFileSync } from 'node:child_process';

export function gitWithToken(token: string, params: string[], cwd: string): string {
  const header = `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`;
  try {
    return execFileSync('git', params, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'http.extraheader',
        GIT_CONFIG_VALUE_0: header,
        GIT_TERMINAL_PROMPT: '0',
      },
    });
  } catch (error) {
    const raw = String((error as { stderr?: unknown }).stderr || '');
    const clean = raw.split(token).join('***').split(header).join('***').trim();
    throw new Error(clean || 'git command failed');
  }
}
