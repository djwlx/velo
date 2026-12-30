import type { MessageKey } from '../../../i18n/index.js';
import { ConfigKey } from '../types.js';

function validHttpUrl(value: string): boolean {
  if (value.length > 2048 || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    return Boolean(url.hostname) && !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}

export function validateMangaConfigValue(key: ConfigKey, value: string): MessageKey | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  if (
    key === ConfigKey.picacgEmail ||
    key === ConfigKey.picacgUsername ||
    key === ConfigKey.jmcomicUsername ||
    key === ConfigKey.ehentaiUsername
  ) {
    return trimmed.length <= 256 && !/[\r\n]/.test(value)
      ? undefined
      : 'invalidMangaProviderConfig';
  }
  if (key === ConfigKey.picacgPassword || key === ConfigKey.jmcomicPassword) {
    return value.length <= 256 && !/[\r\n]/.test(value) ? undefined : 'invalidMangaProviderConfig';
  }
  if (key === ConfigKey.picacgAvatar || key === ConfigKey.jmcomicAvatar) {
    return validHttpUrl(trimmed) ? undefined : 'invalidMangaProviderConfig';
  }
  if (key === ConfigKey.jmcomicUid) {
    return /^\d+$/.test(trimmed) ? undefined : 'invalidMangaProviderConfig';
  }
  if (key === ConfigKey.jmcomicDisplayName) {
    return trimmed.length <= 256 && !/[\r\n]/.test(value)
      ? undefined
      : 'invalidMangaProviderConfig';
  }
  if (key === ConfigKey.ehentaiCookie || key === ConfigKey.jmcomicCookie) {
    return value.length <= 4096 && !/[\r\n]/.test(value) ? undefined : 'invalidMangaProviderConfig';
  }
  if (key === ConfigKey.ehentaiBaseUrl || key === ConfigKey.jmcomicBaseUrl) {
    return validHttpUrl(trimmed) ? undefined : 'invalidMangaProviderConfig';
  }
  if (key === ConfigKey.mangaLibraryRoots) {
    if (trimmed === '') return undefined;
    if (trimmed.length > 20000 || /[\r\n]/.test(value)) return 'invalidMangaProviderConfig';
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (!Array.isArray(parsed) || parsed.length > 50) return 'invalidMangaProviderConfig';
      for (const item of parsed) {
        if (typeof item !== 'string') return 'invalidMangaProviderConfig';
        const normalized = item.trim();
        if (!normalized || !normalized.startsWith('/') || normalized.includes('\u0000')) {
          return 'invalidMangaProviderConfig';
        }
      }
      return undefined;
    } catch {
      return 'invalidMangaProviderConfig';
    }
  }
  if (
    key === ConfigKey.picacgLocalProxy ||
    key === ConfigKey.ehentaiLocalProxy ||
    key === ConfigKey.jmcomicLocalProxy
  ) {
    return trimmed === '' || trimmed === 'true' || trimmed === 'false'
      ? undefined
      : 'invalidMangaProviderConfig';
  }
  return undefined;
}
