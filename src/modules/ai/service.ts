import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { readJsonRecord } from '../../utils/request.js';
import { fail, success } from '../../utils/response.js';
import { getConfigValue } from '../config/service.js';
import { ConfigKey } from '../config/types.js';
import { validateAiConfigValue } from '../config/utils/ai.js';
import { listAiProviderModels, normalizeAiBaseUrl, testAiProvider } from './provider.js';
import type { AiConnectionResult, AiModelsResult } from './provider.js';

export type AiStatus = {
  configured: boolean;
  baseUrl: string;
  model: string;
  connected: boolean;
  latencyMs: number;
  error?: string;
};

type AiConfigInput = {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
};

function resolveConnectionConfig(
  input: Pick<AiConfigInput, 'baseUrl' | 'apiKey'>,
): { baseUrl: string; apiKey: string } | null {
  const rawBaseUrl = input.baseUrl ?? getConfigValue(ConfigKey.aiBaseUrl) ?? '';
  const rawApiKey = input.apiKey ?? getConfigValue(ConfigKey.aiApiKey) ?? '';
  const baseUrl = normalizeAiBaseUrl(rawBaseUrl);
  if (
    !baseUrl ||
    validateAiConfigValue(ConfigKey.aiBaseUrl, rawBaseUrl) ||
    validateAiConfigValue(ConfigKey.aiApiKey, rawApiKey)
  ) {
    return null;
  }
  return { baseUrl, apiKey: rawApiKey.trim() };
}

function resolveConfig(
  input: AiConfigInput,
): { baseUrl: string; apiKey: string; model: string } | null {
  const connection = resolveConnectionConfig(input);
  if (!connection) return null;
  const rawModel = input.model ?? getConfigValue(ConfigKey.aiModel) ?? '';
  const model = rawModel.trim();
  if (!model || validateAiConfigValue(ConfigKey.aiModel, rawModel)) return null;
  return { ...connection, model };
}

export function getAiProviderConfig(): {
  baseUrl: string;
  apiKey: string;
  model: string;
} | null {
  return resolveConfig({});
}

export async function getAiStatus(signal?: AbortSignal): Promise<AiStatus> {
  const config = resolveConfig({});
  if (!config) {
    return {
      configured: false,
      baseUrl: '',
      model: '',
      connected: false,
      latencyMs: 0,
    };
  }
  const result = await testAiProvider(config, signal);
  return {
    configured: true,
    baseUrl: config.baseUrl,
    model: config.model,
    ...result,
  };
}

export async function testAi(
  input: AiConfigInput,
  signal?: AbortSignal,
): Promise<AiConnectionResult | null> {
  const config = resolveConfig(input);
  if (!config) return null;
  return testAiProvider(config, signal);
}

export async function getAiModels(
  input: Pick<AiConfigInput, 'baseUrl' | 'apiKey'>,
  signal?: AbortSignal,
): Promise<AiModelsResult | null> {
  const config = resolveConnectionConfig(input);
  if (!config) return null;
  return listAiProviderModels(config, signal);
}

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

export const getAiStatusHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  return c.json(success(await getAiStatus(c.req.raw.signal)));
};

export const getAiModelsHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = (await readJsonRecord(c.req)) ?? {};
  const fields = parseFields(record, ['baseUrl', 'apiKey']);
  if (!fields) {
    return c.json(fail('invalidAiConfig', ErrorCode.ValidationFailed), 400);
  }
  const result = await getAiModels(fields, c.req.raw.signal);
  if (!result) {
    return c.json(fail('invalidAiConfig', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(result));
};

export const testAiHandler: Handler = async (c) => {
  c.header('Cache-Control', 'no-store');
  const record = (await readJsonRecord(c.req)) ?? {};
  const fields = parseFields(record, ['baseUrl', 'apiKey', 'model']);
  if (!fields) {
    return c.json(fail('invalidAiConfig', ErrorCode.ValidationFailed), 400);
  }
  const result = await testAi(fields, c.req.raw.signal);
  if (!result) {
    return c.json(fail('invalidAiConfig', ErrorCode.ValidationFailed), 400);
  }
  return c.json(success(result));
};
