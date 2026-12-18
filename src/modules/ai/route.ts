import { ErrorCode } from '@velo/shared';
import { Hono } from 'hono';

import { requirePermission } from '../../middleware/auth.js';
import { fail, success } from '../../utils/response.js';
import { getAiModels, getAiStatus, testAi } from './service.js';

export const aiRoute = new Hono();

aiRoute.use('*', requirePermission('admin'));

function parseFields(
  record: Record<string, unknown>,
  keys: readonly string[],
): { baseUrl?: string; apiKey?: string; model?: string } | null {
  const fields: { baseUrl?: string; apiKey?: string; model?: string } = {};
  for (const key of keys) {
    const value = record[key];
    if (value === undefined) continue;
    if (typeof value !== 'string') return null;
    if (key === 'baseUrl') fields.baseUrl = value.trim();
    else if (key === 'apiKey') fields.apiKey = value.trim();
    else if (key === 'model') fields.model = value.trim();
  }
  return fields;
}

aiRoute.get('/status', async (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(await getAiStatus(c.req.raw.signal)));
});

aiRoute.post('/models', async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (body !== null && (typeof body !== 'object' || Array.isArray(body))) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const fields = parseFields(record, ['baseUrl', 'apiKey']);
  if (!fields) {
    return c.json(fail('invalidAiConfig', ErrorCode.ValidationFailed), 400);
  }
  const result = await getAiModels(fields, c.req.raw.signal);
  if (!result) {
    return c.json(fail('invalidAiConfig', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(result));
});

aiRoute.post('/test', async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (body !== null && (typeof body !== 'object' || Array.isArray(body))) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const fields = parseFields(record, ['baseUrl', 'apiKey', 'model']);
  if (!fields) {
    return c.json(fail('invalidAiConfig', ErrorCode.ValidationFailed), 400);
  }
  const result = await testAi(fields, c.req.raw.signal);
  if (!result) {
    return c.json(fail('invalidAiConfig', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(result));
});
