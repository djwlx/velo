import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { AstrBotClient, normalizeAstrBotBaseUrl } from '../../../libs/astrbot/index.js';
import type { AstrBotClientOptions, AstrBotConnectionResult } from '../../../libs/astrbot/index.js';
import { fail, success } from '../../../utils/response.js';
import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import { validateAstrBotConfigValue } from '../../config/utils/astrbot.js';
import { getAstrBotConfig } from './config.js';

export type AstrBotStatus = {
  configured: boolean;
  baseUrl: string;
  connected: boolean;
  latencyMs: number;
  error?: string;
};

export async function getAstrBotStatus(signal?: AbortSignal): Promise<AstrBotStatus> {
  const config = getAstrBotConfig();
  if (!config) {
    return { configured: false, baseUrl: '', connected: false, latencyMs: 0 };
  }
  const result = await new AstrBotClient(config).testConnection(signal);
  return {
    configured: true,
    baseUrl: config.baseUrl,
    ...result,
  };
}

function resolveTestConfig(input: {
  baseUrl?: string;
  apiKey?: string;
}): AstrBotClientOptions | null {
  const baseUrl = input.baseUrl ?? getConfigValue(ConfigKey.astrbotBaseUrl)?.trim() ?? '';
  const apiKey = input.apiKey ?? getConfigValue(ConfigKey.astrbotApiKey)?.trim() ?? '';
  const normalized = normalizeAstrBotBaseUrl(baseUrl);
  if (
    !normalized ||
    !apiKey ||
    validateAstrBotConfigValue(ConfigKey.astrbotBaseUrl, baseUrl) ||
    validateAstrBotConfigValue(ConfigKey.astrbotApiKey, apiKey)
  ) {
    return null;
  }
  return { baseUrl: normalized, apiKey };
}

export async function testAstrBot(
  input: { baseUrl?: string; apiKey?: string },
  signal?: AbortSignal,
): Promise<AstrBotConnectionResult | null> {
  const config = resolveTestConfig(input);
  if (!config) return null;
  return new AstrBotClient(config).testConnection(signal);
}

export const getAstrBotStatusHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(await getAstrBotStatus(c.req.raw.signal)));
};

export const testAstrBotHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (body !== null && (typeof body !== 'object' || Array.isArray(body))) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const record = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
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
};
