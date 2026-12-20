import { getConfigValue } from '../../config/service.js';
import { ConfigKey } from '../../config/types.js';
import { picProviders } from '../providers/index.js';
import type { PicCategory, PicProvider, PicRequestOptions } from '../types.js';

export type ProviderAvailability = {
  provider: string;
  providerName: string;
  category: PicCategory;
  available: boolean;
  enabled: boolean;
};

export type ProviderSummary = {
  provider: string;
  providerName: string;
  category: PicCategory;
  enabled: boolean;
};

export function selectPicProviders(query: { category?: number; provider?: string }): PicProvider[] {
  return picProviders.filter((provider) => {
    if (query.category !== undefined && provider.category !== query.category) return false;
    if (query.provider !== undefined && provider.key !== query.provider) return false;
    return true;
  });
}

async function checkProviderAvailability(
  provider: PicProvider,
  disabledProviders: ReadonlySet<string>,
  options: PicRequestOptions,
): Promise<ProviderAvailability> {
  let available = false;
  try {
    available = await provider.isAvailable(options);
  } catch {
    available = false;
  }
  return {
    provider: provider.key,
    providerName: provider.name,
    category: provider.category,
    available,
    enabled: !disabledProviders.has(provider.key),
  };
}

export function listPicProviders(): ProviderSummary[] {
  const disabledProviders = getDisabledPicProviderKeys();
  return picProviders.map((provider) => ({
    provider: provider.key,
    providerName: provider.name,
    category: provider.category,
    enabled: !disabledProviders.has(provider.key),
  }));
}

export async function getProviderAvailability(
  options: PicRequestOptions = {},
  providerKey?: string,
): Promise<ProviderAvailability[]> {
  const disabledProviders = getDisabledPicProviderKeys();
  const providers = providerKey
    ? picProviders.filter((provider) => provider.key === providerKey)
    : picProviders;
  return Promise.all(
    providers.map((provider) => checkProviderAvailability(provider, disabledProviders, options)),
  );
}

export function getDisabledPicProviderKeys(): Set<string> {
  const raw = getConfigValue(ConfigKey.disabledPicProviders);
  if (!raw) return new Set();

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    const validKeys = new Set(picProviders.map((provider) => provider.key));
    return new Set(
      parsed.filter((key): key is string => typeof key === 'string' && validKeys.has(key)),
    );
  } catch {
    return new Set();
  }
}
