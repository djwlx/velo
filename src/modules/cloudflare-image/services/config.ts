import {
  isCloudflareImageLargeFileChannelType,
  normalizeCloudflareImageBaseUrl,
} from '../../../libs/cloudflare-image/index.js';
import type {
  CloudflareImageClientOptions,
  CloudflareImageLargeFileChannelType,
  CloudflareImageUploadConfig,
} from '../../../libs/cloudflare-image/index.js';
import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import { parseCloudflareImageChannelNames } from '../../config/utils/cloudflare-image.js';

function getLargeChannelType(): CloudflareImageLargeFileChannelType | '' {
  const value = getConfigValue(ConfigKey.cloudflareImageLargeChannelType)?.trim() ?? '';
  return isCloudflareImageLargeFileChannelType(value) ? value : '';
}

function getUploadThread(): number | undefined {
  const raw = getConfigValue(ConfigKey.cloudflareImageUploadThread)?.trim() ?? '';
  if (!/^\d+$/.test(raw)) return undefined;
  const value = Number(raw);
  return value >= 1 && value <= 32 ? value : undefined;
}

function getUploadConfig(): CloudflareImageUploadConfig {
  return {
    uploadFolder: getConfigValue(ConfigKey.cloudflareImageUploadFolder)?.trim() ?? '',
    smallChannelNames: parseCloudflareImageChannelNames(
      getConfigValue(ConfigKey.cloudflareImageSmallChannelName) ?? '',
    ),
    largeChannelName:
      getConfigValue(ConfigKey.cloudflareImageLargeChannelName)?.trim() ?? '',
    largeChannelType: getLargeChannelType(),
    uploadThread: getUploadThread(),
  };
}

export function getCloudflareImageConfig(): CloudflareImageClientOptions | null {
  const baseUrl = normalizeCloudflareImageBaseUrl(
    getConfigValue(ConfigKey.cloudflareImageBaseUrl) ?? '',
  );
  const apiToken = getConfigValue(ConfigKey.cloudflareImageApiToken)?.trim() ?? '';
  if (!baseUrl || !apiToken) return null;
  return { baseUrl, apiToken, upload: getUploadConfig() };
}
