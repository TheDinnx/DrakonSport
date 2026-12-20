import type { Env } from '../../core/env';

export const onRequestGet: PagesFunction<Env> = async () =>
  new Response(JSON.stringify({ now: Date.now() }), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff',
    },
  });
