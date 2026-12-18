import { ErrorCode } from '@velo/shared';
import { Hono } from 'hono';

import { getConfigValue } from '../config/service.js';
import { validateMailConfigValue } from '../config/mail.js';
import { ConfigKey } from '../config/types.js';
import { requirePermission } from '../../middleware/auth.js';
import { fail, success } from '../../utils/response.js';
import { testMailConnection } from './connection.js';

export const mailRoute = new Hono();

mailRoute.use('*', requirePermission('admin'));

mailRoute.post('/test', async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (body !== null && (typeof body !== 'object' || Array.isArray(body))) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};

  let host: string | undefined;
  if (record.host !== undefined) {
    if (typeof record.host !== 'string') {
      return c.json(fail('invalidMailConfig', ErrorCode.ValidationFailed), 400);
    }
    host = record.host.trim();
    if (!host || validateMailConfigValue(ConfigKey.mailHost, host)) {
      return c.json(fail('invalidMailConfig', ErrorCode.ValidationFailed), 400);
    }
  }

  let port: number | undefined;
  if (record.port !== undefined) {
    const text =
      typeof record.port === 'number'
        ? String(record.port)
        : typeof record.port === 'string'
          ? record.port.trim()
          : '';
    if (
      !/^\d+$/.test(text) ||
      validateMailConfigValue(ConfigKey.mailPort, text)
    ) {
      return c.json(fail('invalidMailConfig', ErrorCode.ValidationFailed), 400);
    }
    port = Number(text);
  }

  let secure: boolean | undefined;
  if (record.secure !== undefined) {
    if (typeof record.secure === 'boolean') secure = record.secure;
    else if (record.secure === 'true' || record.secure === 'false') {
      secure = record.secure === 'true';
    } else {
      return c.json(fail('invalidMailConfig', ErrorCode.ValidationFailed), 400);
    }
  }

  host ??= getConfigValue(ConfigKey.mailHost)?.trim() ?? '';
  if (port === undefined) {
    const savedPort = Number(getConfigValue(ConfigKey.mailPort)?.trim() ?? '');
    if (Number.isSafeInteger(savedPort) && savedPort >= 1 && savedPort <= 65535) {
      port = savedPort;
    }
  }
  secure ??= (getConfigValue(ConfigKey.mailSecure) ?? 'true') !== 'false';

  if (
    !host ||
    !port ||
    port < 1 ||
    port > 65535 ||
    validateMailConfigValue(ConfigKey.mailHost, host)
  ) {
    return c.json(fail('invalidMailConfig', ErrorCode.ValidationFailed), 400);
  }

  const result = await testMailConnection({ host, port, secure });
  return c.json(success(result));
});
