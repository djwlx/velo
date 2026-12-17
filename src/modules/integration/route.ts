import { Hono } from 'hono';

import { fail, success } from '../../utils/response.js';
import {
  getProviderAvailability,
  handleRandomPicRequest,
  listPicProviders,
} from './service.js';

export const integrationRoute = new Hono();

integrationRoute.get('/pic/providers', async (c) => {
  c.header('Cache-Control', 'no-store');
  const providers = await getProviderAvailability(
    { signal: c.req.raw.signal },
    c.req.query('provider') || undefined,
  );
  return c.json(success(providers));
});

integrationRoute.get('/pic/providers/list', (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(listPicProviders()));
});

integrationRoute.get('/pic/random', async (c) => {
  c.header('Cache-Control', 'no-store');
  const result = await handleRandomPicRequest({
    category: c.req.query('category'),
    keyword: c.req.query('keyword'),
    provider: c.req.query('provider') ?? c.req.query('source'),
    mode: c.req.query('mode'),
    accept: c.req.header('Accept'),
    secFetchDest: c.req.header('Sec-Fetch-Dest'),
    signal: c.req.raw.signal,
  });

  if (!result.ok) {
    if (result.error) {
      c.get('logger').error({ err: result.error }, 'random integration pic failed');
    }
    return c.json(fail(result.message, result.code), result.status);
  }

  if (result.kind === 'image') {
    return new Response(result.body, {
      status: 200,
      headers: {
        'Content-Type': result.contentType,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  return c.json(success(result.pic));
});
