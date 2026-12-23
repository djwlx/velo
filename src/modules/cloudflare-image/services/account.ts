import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import {
  CloudflareImageClient,
  normalizeCloudflareImageBaseUrl,
} from '../../../libs/cloudflare-image/index.js';
import type {
  CloudflareImageClientOptions,
  CloudflareImageConnectionResult,
} from '../../../libs/cloudflare-image/index.js';
import { fail, success } from '../../../utils/response.js';
import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import { validateCloudflareImageConfigValue } from '../../config/utils/cloudflare-image.js';
import { getCloudflareImageConfig } from './config.js';

export type CloudflareImageStatus = {
  configured: boolean;
  baseUrl: string;
  connected: boolean;
  latencyMs: number;
  error?: string;
};

export async function getCloudflareImageStatus(
  signal?: AbortSignal,
): Promise<CloudflareImageStatus> {
  const config = getCloudflareImageConfig();
  if (!config) {
    return { configured: false, baseUrl: '', connected: false, latencyMs: 0 };
  }
  const result = await new CloudflareImageClient(config).testConnection(signal);
  return {
    configured: true,
    baseUrl: config.baseUrl,
    ...result,
  };
}

function resolveTestConfig(input: {
  baseUrl?: string;
  apiToken?: string;
}): CloudflareImageClientOptions | null {
  const baseUrl =
    input.baseUrl ?? getConfigValue(ConfigKey.cloudflareImageBaseUrl)?.trim() ?? '';
  const apiToken =
    input.apiToken ?? getConfigValue(ConfigKey.cloudflareImageApiToken)?.trim() ?? '';
  const normalized = normalizeCloudflareImageBaseUrl(baseUrl);
  if (
    !normalized ||
    !apiToken ||
    validateCloudflareImageConfigValue(ConfigKey.cloudflareImageBaseUrl, baseUrl) ||
    validateCloudflareImageConfigValue(ConfigKey.cloudflareImageApiToken, apiToken)
  ) {
    return null;
  }
  return { baseUrl: normalized, apiToken };
}

export async function testCloudflareImage(
  input: { baseUrl?: string; apiToken?: string },
  signal?: AbortSignal,
): Promise<CloudflareImageConnectionResult | null> {
  const config = resolveTestConfig(input);
  if (!config) return null;
  return new CloudflareImageClient(config).testConnection(signal);
}

export const getCloudflareImageStatusHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(await getCloudflareImageStatus(c.req.raw.signal)));
};

export const testCloudflareImageHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const body = await c.req.json<unknown>().catch(() => null);
  if (body !== null && (typeof body !== 'object' || Array.isArray(body))) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }
  const record = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  let baseUrl: string | undefined;
  if (record.baseUrl !== undefined) {
    if (typeof record.baseUrl !== 'string') {
      return c.json(fail('invalidCloudflareImageConfig', ErrorCode.ValidationFailed), 400);
    }
    baseUrl = record.baseUrl.trim();
  }
  let apiToken: string | undefined;
  if (record.apiToken !== undefined) {
    if (typeof record.apiToken !== 'string') {
      return c.json(fail('invalidCloudflareImageConfig', ErrorCode.ValidationFailed), 400);
    }
    apiToken = record.apiToken.trim();
  }
  const result = await testCloudflareImage(
    {
      ...(baseUrl !== undefined ? { baseUrl } : {}),
      ...(apiToken !== undefined ? { apiToken } : {}),
    },
    c.req.raw.signal,
  );
  if (!result) {
    return c.json(fail('invalidCloudflareImageConfig', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(result));
};
