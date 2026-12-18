import { ErrorCode } from '@velo/shared';
import { Hono } from 'hono';

import { requirePermission } from '../../middleware/auth.js';
import { fail, success } from '../../utils/response.js';
import { getAstrBotStatus, testAstrBot } from './services/account.js';

export const astrbotRoute = new Hono();

astrbotRoute.use('*', requirePermission('admin'));

astrbotRoute.get('/status', async (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(await getAstrBotStatus(c.req.raw.signal)));
});

astrbotRoute.post('/test', async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (body !== null && (typeof body !== 'object' || Array.isArray(body))) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  let baseUrl: string | undefined;
  if (record.baseUrl !== undefined) {
    if (typeof record.baseUrl !== 'string') {
      return c.json(fail('invalidAstrbotConfig', ErrorCode.ValidationFailed), 400);
    }
    baseUrl = record.baseUrl.trim();
  }
  let apiKey: string | undefined;
  if (record.apiKey !== undefined) {
    if (typeof record.apiKey !== 'string') {
      return c.json(fail('invalidAstrbotConfig', ErrorCode.ValidationFailed), 400);
    }
    apiKey = record.apiKey.trim();
  }
  const result = await testAstrBot(
    {
      ...(baseUrl !== undefined ? { baseUrl } : {}),
      ...(apiKey !== undefined ? { apiKey } : {}),
    },
    c.req.raw.signal,
  );
  if (!result) {
    return c.json(fail('invalidAstrbotConfig', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(result));
});
