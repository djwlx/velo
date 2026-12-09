import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { decrypt, encrypt } from '../../libs/crypto.js';
import { fail, success } from '../../utils/response.js';
import { getAppVersion } from '../../utils/version.js';
import { deleteConfig, getConfig, setConfig } from './repository.js';
import { ConfigKey } from './types.js';
import { isConfigKey, isSensitive } from './utils.js';

export function getConfigValue(key: ConfigKey): string | undefined {
  const row = getConfig(key);
  if (!row) return undefined;
  return isSensitive(key) ? decrypt(row.value) : row.value;
}

export function setConfigValue(key: ConfigKey, value: string): void {
  setConfig(key, isSensitive(key) ? encrypt(value) : value);
  // 首次写入 115 Cookie 时补上代理开关默认值。
  if (key === ConfigKey.cookie115 && !getConfig(ConfigKey.proxy115)) {
    setConfig(ConfigKey.proxy115, 'false');
  }
}

export const setConfigHandler: Handler = async (c) => {
  const body = await c.req.json<{ key?: string; value?: string }>();
  if (!body.key || !isConfigKey(body.key)) {
    return c.json(fail('invalidConfigKey', ErrorCode.ValidationFailed), 400);
  }
  if (body.value === undefined) {
    return c.json(fail('valueRequired', ErrorCode.ValidationFailed), 400);
  }
  setConfigValue(body.key, body.value);
  return c.json(success({ key: body.key }));
};

export const getVersionHandler: Handler = (c) => c.json(success({ version: getAppVersion() }));

export const deleteConfigHandler: Handler = (c) => {
  const key = c.req.param('key') ?? '';
  if (!isConfigKey(key)) {
    return c.json(fail('invalidConfigKey', ErrorCode.ValidationFailed), 400);
  }
  deleteConfig(key);
  return c.json(success({ key }));
};
