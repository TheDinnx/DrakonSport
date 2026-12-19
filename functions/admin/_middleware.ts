import type { Env } from '../core/env';
import { bootstrap } from '../core/boot';

export const onRequest: PagesFunction<Env> = async ({ env, next }) => {
  try {
    await bootstrap(env);
  } catch {
    return new Response('Not found', { status: 404 });
  }
  return next();
};
