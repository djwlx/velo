import { isCloudflareImageLargeFileChannelType } from '../../../libs/cloudflare-image/index.js';
import type { MessageKey } from '../../../i18n/index.js';
import { ConfigKey } from '../types.js';

const CHANNEL_NAME_SEPARATOR = /[\r\n,，;；]+/;
const MAX_SMALL_CHANNEL_NAMES = 64;
const MAX_CHANNEL_NAME_LENGTH = 256;

export function parseCloudflareImageChannelNames(value: string): string[] {
  const names = value
    .split(CHANNEL_NAME_SEPARATOR)
    .map((name) => name.trim())
    .filter(Boolean);
  return [...new Set(names)];
}

export function validateCloudflareImageConfigValue(
  key: ConfigKey,
  value: string,
): MessageKey | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  if (key === ConfigKey.cloudflareImageBaseUrl) {
    if (trimmed.length > 2048 || /\s/.test(trimmed)) return 'invalidCloudflareImageConfig';
    try {
      const url = new URL(trimmed);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return 'invalidCloudflareImageConfig';
      }
      if (!url.hostname || url.username || url.password || url.search || url.hash) {
        return 'invalidCloudflareImageConfig';
      }
      return undefined;
    } catch {
      return 'invalidCloudflareImageConfig';
    }
  }
  if (key === ConfigKey.cloudflareImageApiToken) {
    return value.length <= 4096 && !/[\r\n]/.test(value)
      ? undefined
      : 'invalidCloudflareImageConfig';
  }
  if (key === ConfigKey.cloudflareImageUploadFolder) {
    return trimmed.length <= 512 && !/[\r\n]/.test(value)
      ? undefined
      : 'invalidCloudflareImageConfig';
  }
  if (key === ConfigKey.cloudflareImageSmallChannelName) {
    if (value.length > 4096) return 'invalidCloudflareImageConfig';
    const names = parseCloudflareImageChannelNames(value);
    if (
      names.length > MAX_SMALL_CHANNEL_NAMES ||
      names.some((name) => name.length > MAX_CHANNEL_NAME_LENGTH)
    ) {
      return 'invalidCloudflareImageConfig';
    }
    return undefined;
  }
  if (key === ConfigKey.cloudflareImageLargeChannelName) {
    return trimmed.length <= MAX_CHANNEL_NAME_LENGTH && !/[\r\n]/.test(value)
      ? undefined
      : 'invalidCloudflareImageConfig';
  }
  if (key === ConfigKey.cloudflareImageLargeChannelType) {
    return isCloudflareImageLargeFileChannelType(trimmed)
      ? undefined
      : 'invalidCloudflareImageConfig';
  }
  if (key === ConfigKey.cloudflareImageUploadThread) {
    if (!/^\d+$/.test(trimmed)) return 'invalidCloudflareImageConfig';
    const thread = Number(trimmed);
    return thread >= 1 && thread <= 32 ? undefined : 'invalidCloudflareImageConfig';
  }
  return undefined;
}
