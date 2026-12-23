import type { CloudflareImageClientOptions } from '../../../libs/cloudflare-image/index.js';
import { normalizeCloudflareImageBaseUrl } from '../../../libs/cloudflare-image/index.js';
import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';

export function getCloudflareImageConfig(): CloudflareImageClientOptions | null {
  const baseUrl = normalizeCloudflareImageBaseUrl(
    getConfigValue(ConfigKey.cloudflareImageBaseUrl) ?? '',
  );
  const apiToken = getConfigValue(ConfigKey.cloudflareImageApiToken)?.trim() ?? '';
  if (!baseUrl || !apiToken) return null;
  return { baseUrl, apiToken };
}
