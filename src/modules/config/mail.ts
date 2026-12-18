import type { MessageKey } from '../../i18n/index.js';
import { ConfigKey } from './types.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hasInvalidHostChars(value: string): boolean {
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (code <= 0x20 || code === 0x7f) return true;
  }
  return false;
}

export function validateMailConfigValue(
  key: ConfigKey,
  value: string,
): MessageKey | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  switch (key) {
    case ConfigKey.mailHost:
      return trimmed.length <= 255 && !hasInvalidHostChars(trimmed)
        ? undefined
        : 'invalidMailConfig';
    case ConfigKey.mailPort: {
      if (!/^\d+$/.test(trimmed)) return 'invalidMailConfig';
      const port = Number(trimmed);
      return Number.isSafeInteger(port) && port >= 1 && port <= 65535
        ? undefined
        : 'invalidMailConfig';
    }
    case ConfigKey.mailSecure:
      return trimmed === 'true' || trimmed === 'false' ? undefined : 'invalidMailConfig';
    case ConfigKey.mailFrom:
      return trimmed.length <= 320 && EMAIL_PATTERN.test(trimmed)
        ? undefined
        : 'invalidMailConfig';
    case ConfigKey.mailFromName:
      return trimmed.length <= 100 ? undefined : 'invalidMailConfig';
    case ConfigKey.mailUser:
      return trimmed.length <= 320 ? undefined : 'invalidMailConfig';
    case ConfigKey.mailPassword:
      return value.length <= 2048 ? undefined : 'invalidMailConfig';
    default:
      return undefined;
  }
}
