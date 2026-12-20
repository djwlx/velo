import type { MessageKey } from '../../../i18n/index.js';
import { ConfigKey } from '../types.js';

export function validateAiConfigValue(key: ConfigKey, value: string): MessageKey | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  if (key === ConfigKey.aiBaseUrl) {
    if (trimmed.length > 2048 || /\s/.test(trimmed)) return 'invalidAiConfig';
    try {
      const url = new URL(trimmed);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return 'invalidAiConfig';
      }
      if (!url.hostname || url.username || url.password || url.search || url.hash) {
        return 'invalidAiConfig';
      }
      return undefined;
    } catch {
      return 'invalidAiConfig';
    }
  }
  if (key === ConfigKey.aiApiKey) {
    return value.length <= 4096 && !/[\r\n]/.test(value) ? undefined : 'invalidAiConfig';
  }
  if (key === ConfigKey.aiModel) {
    return value.length <= 200 && !/[\r\n]/.test(value) ? undefined : 'invalidAiConfig';
  }
  return undefined;
}
