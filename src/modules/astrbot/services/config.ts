import type { AstrBotClientOptions } from '../../../libs/astrbot/index.js';
import { normalizeAstrBotBaseUrl } from '../../../libs/astrbot/index.js';
import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';

export function getAstrBotConfig(): AstrBotClientOptions | null {
  const baseUrl = normalizeAstrBotBaseUrl(getConfigValue(ConfigKey.astrbotBaseUrl) ?? '');
  const apiKey = getConfigValue(ConfigKey.astrbotApiKey)?.trim() ?? '';
  if (!baseUrl || !apiKey) return null;
  return { baseUrl, apiKey };
}
