import type { MessageKey } from '../../../i18n/index.js';
import { ConfigKey } from '../types.js';

export function validateAstrBotConfigValue(key: ConfigKey, value: string): MessageKey | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  if (key === ConfigKey.astrbotBaseUrl) {
    if (trimmed.length > 2048 || /\s/.test(trimmed)) return 'invalidAstrbotConfig';
    try {
      const url = new URL(trimmed);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return 'invalidAstrbotConfig';
      }
      if (!url.hostname || url.username || url.password || url.search || url.hash) {
        return 'invalidAstrbotConfig';
      }
      return undefined;
    } catch {
      return 'invalidAstrbotConfig';
    }
  }
  if (key === ConfigKey.astrbotApiKey) {
    return value.length <= 4096 && !/[\r\n]/.test(value) ? undefined : 'invalidAstrbotConfig';
  }
  if (key === ConfigKey.astrbotRecipient) {
    return trimmed.length <= 512 && !/\s/.test(trimmed) ? undefined : 'invalidAstrbotConfig';
  }
  return undefined;
}
