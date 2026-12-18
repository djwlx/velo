import { validateAiConfigValue } from '../config/ai.js';
import { getConfigValue } from '../config/service.js';
import { ConfigKey } from '../config/types.js';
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
