import { getConfigValue } from '../config/service.js';
import { ConfigKey } from '../config/types.js';
import { picProviders } from './providers/index.js';

export function getDisabledPicProviderKeys(): Set<string> {
  const raw = getConfigValue(ConfigKey.disabledPicProviders);
  if (!raw) return new Set();

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    const validKeys = new Set(picProviders.map((provider) => provider.key));
    return new Set(
      parsed.filter(
        (key): key is string => typeof key === 'string' && validKeys.has(key),
      ),
    );
  } catch {
    return new Set();
  }
}
