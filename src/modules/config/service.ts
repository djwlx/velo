import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';
import { z } from 'zod';

import { decrypt, encrypt } from '../../libs/crypto.js';
import { fail, success } from '../../utils/response.js';
import { getAppVersion } from '../../utils/version.js';
import { deleteConfig, getConfig, setConfig } from './repository.js';
import { ConfigKey } from './types.js';
import { validateAiConfigValue } from './utils/ai.js';
import { validateAstrBotConfigValue } from './utils/astrbot.js';
import { validateCloudflareImageConfigValue } from './utils/cloudflare-image.js';
import { isConfigKey, isSensitive } from './utils/index.js';
import { validateMailConfigValue } from './utils/mail.js';
import { validateMangaConfigValue } from './utils/manga.js';

const configCache = new Map<ConfigKey, string | null>();

export function getConfigValue(key: ConfigKey): string | undefined {
  if (configCache.has(key)) return configCache.get(key) ?? undefined;
  const row = getConfig(key);
  if (!row) {
    configCache.set(key, null);
    return undefined;
  }
  const value = isSensitive(key) ? decrypt(row.value) : row.value;
  configCache.set(key, value);
  return value;
}

function setConfigValueOnly(key: ConfigKey, value: string): void {
  setConfig(key, isSensitive(key) ? encrypt(value) : value);
  configCache.set(key, value);
}

function deleteConfigValue(key: ConfigKey): void {
  deleteConfig(key);
  configCache.delete(key);
}

export function setConfigValue(key: ConfigKey, value: string): void {
  setConfigValueOnly(key, value);
  // 首次写入 115 Cookie 时补上代理开关默认值。
  if (key === ConfigKey.cookie115 && getConfigValue(ConfigKey.proxy115) === undefined) {
    setConfigValueOnly(ConfigKey.proxy115, 'false');
  }
  // 账号或密码变化后清掉缓存的 PicACG 用户名，等下次验证时重新获取。
  if (key === ConfigKey.picacgEmail || key === ConfigKey.picacgPassword) {
    if (getConfigValue(ConfigKey.picacgUsername) !== undefined) {
      deleteConfigValue(ConfigKey.picacgUsername);
    }
    if (getConfigValue(ConfigKey.picacgAvatar) !== undefined) {
      deleteConfigValue(ConfigKey.picacgAvatar);
    }
  }
  // 禁漫账号或密码变化后清掉已缓存的登录会话和资料，等下次请求重新登录。
  if (key === ConfigKey.jmcomicUsername || key === ConfigKey.jmcomicPassword) {
    for (const profileKey of [
      ConfigKey.jmcomicCookie,
      ConfigKey.jmcomicUid,
      ConfigKey.jmcomicDisplayName,
      ConfigKey.jmcomicAvatar,
    ]) {
      if (getConfigValue(profileKey) !== undefined) deleteConfigValue(profileKey);
    }
  }
}

const setConfigBodySchema = z.object({
  values: z.record(z.string(), z.string()),
});

/** 解析 `?keys=a,b`；缺省时返回全部配置项。 */
function resolveConfigKeys(keysParam: string | undefined): ConfigKey[] | null {
  if (keysParam === undefined || keysParam.trim() === '') {
    return Object.values(ConfigKey) as ConfigKey[];
  }
  const requested = [
    ...new Set(
      keysParam
        .split(',')
        .map((key) => key.trim())
        .filter(Boolean),
    ),
  ];
  if (requested.length === 0 || requested.some((key) => !isConfigKey(key))) {
    return null;
  }
  return requested as ConfigKey[];
}

export const getConfigHandler: Handler = (c) => {
  const keys = resolveConfigKeys(c.req.query('keys'));
  if (keys === null) {
    return c.json(fail('invalidConfigKey', ErrorCode.ValidationFailed), 400);
  }

  const values: Partial<Record<ConfigKey, string>> = {};
  for (const key of keys) {
    values[key] = getConfigValue(key) ?? '';
  }

  // 仅管理员可见，返回原始值便于在设置页直接编辑。
  c.header('Cache-Control', 'no-store');
  return c.json(success({ values }));
};

export const setConfigHandler: Handler = async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = setConfigBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }

  // 先整体校验再写入，避免部分成功。
  const updates: Array<[ConfigKey, string]> = [];
  for (const [key, value] of Object.entries(parsed.data.values)) {
    if (!isConfigKey(key)) {
      return c.json(fail('invalidConfigKey', ErrorCode.ValidationFailed), 400);
    }
    const validationError =
      validateMailConfigValue(key, value) ??
      validateAstrBotConfigValue(key, value) ??
      validateAiConfigValue(key, value) ??
      validateCloudflareImageConfigValue(key, value) ??
      validateMangaConfigValue(key, value);
    if (validationError) {
      return c.json(fail(validationError, ErrorCode.ValidationFailed), 400);
    }
    updates.push([key, value]);
  }
  if (updates.length === 0) {
    return c.json(fail('noFieldsToUpdate', ErrorCode.ValidationFailed), 400);
  }

  for (const [key, value] of updates) {
    setConfigValue(key, value);
  }
  return c.json(success({ values: parsed.data.values }));
};

export const getVersionHandler: Handler = (c) => c.json(success({ version: getAppVersion() }));

export const deleteConfigHandler: Handler = (c) => {
  const key = c.req.param('key') ?? '';
  if (!isConfigKey(key)) {
    return c.json(fail('invalidConfigKey', ErrorCode.ValidationFailed), 400);
  }
  deleteConfigValue(key);
  return c.json(success({ key }));
};
