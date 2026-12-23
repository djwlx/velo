import type { MessageKey } from '../../../i18n/index.js';
import { ConfigKey } from '../types.js';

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
  return undefined;
}
