import type { Env } from '../core/env';
import { bootstrap } from '../core/boot';
import { reply } from '../core/http';

const NEEDS_DB = /^\/api\/(auth|admin)(\/|$)|^\/api\/v1\/(channels|play|relay|ping)$/;

export const onRequest: PagesFunction<Env> = async ({ request, env, next }) => {
  const path = new URL(request.url).pathname;
  let ready = true;
  try {
    await bootstrap(env);
  } catch {
    ready = false;
  }
  if (!ready && NEEDS_DB.test(path)) return reply({ error: 'no_database' }, 503);
  return next();
};
