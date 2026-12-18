import { AstrBotClient, normalizeAstrBotBaseUrl } from '../../../libs/astrbot/index.js';
import type {
  AstrBotClientOptions,
  AstrBotConnectionResult,
} from '../../../libs/astrbot/index.js';
import { validateAstrBotConfigValue } from '../../config/astrbot.js';
import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import { getAstrBotConfig } from '../config.js';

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
