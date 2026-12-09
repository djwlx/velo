import { eq } from 'drizzle-orm';

import { decrypt, encrypt } from '../../libs/crypto.js';
import { db } from '../../libs/db/index.js';
import { getProviderDefinition } from './definitions.js';
import { providerAccounts } from './schema.js';

export type ProviderConfigValue = string | number | boolean;
export type ProviderConfig = Record<string, ProviderConfigValue>;

export type StoredProvider = {
  id: number;
  provider: string;
  name: string;
  config: ProviderConfig;
  createdAt: string;
  updatedAt: string;
};

function isConfigValue(value: unknown): value is ProviderConfigValue {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

function decryptCredential(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    return decrypt(value);
  } catch {
    return undefined;
  }
}

function rowToProvider(row: typeof providerAccounts.$inferSelect): StoredProvider {
  const provider = getProviderDefinition(row.provider);
  const config: ProviderConfig = {};

  if (provider) {
    const credentials = (row.credentials ?? {}) as Record<string, unknown>;
    const settings = (row.settings ?? {}) as Record<string, unknown>;

    for (const field of provider.fields) {
      if (field.secret) {
        const value = decryptCredential(credentials[field.key]);
        if (value !== undefined) config[field.key] = value;
      } else {
        const value = settings[field.key];
        if (isConfigValue(value)) config[field.key] = value;
      }
    }
  }

  return {
    id: row.id,
    provider: row.provider,
    name: row.name,
    config,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function getStoredProvider(providerId: string): StoredProvider | undefined {
  const row = db
    .select()
    .from(providerAccounts)
    .where(eq(providerAccounts.provider, providerId))
    .get();
  return row ? rowToProvider(row) : undefined;
}

export function listStoredProviders(): StoredProvider[] {
  return db.select().from(providerAccounts).all().map(rowToProvider);
}

export function saveProvider(providerId: string, config: ProviderConfig): StoredProvider {
  const provider = getProviderDefinition(providerId);
  if (!provider) throw new Error(`Unknown provider: ${providerId}`);

  const existing = getStoredProvider(providerId);
  const merged: ProviderConfig = { ...existing?.config, ...config };
  const credentials: Record<string, string> = {};
  const settings: ProviderConfig = {};

  for (const field of provider.fields) {
    const value = merged[field.key];
    if (value === undefined) continue;
    if (field.secret) {
      credentials[field.key] = encrypt(String(value));
    } else {
      settings[field.key] = value;
    }
  }

  const now = new Date();
  const row = db
    .insert(providerAccounts)
    .values({
      provider: providerId,
      name: provider.name,
      credentials,
      settings,
      createdAt: existing ? new Date(existing.createdAt) : now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: providerAccounts.provider,
      set: {
        name: provider.name,
        credentials,
        settings,
        updatedAt: now,
      },
    })
    .returning()
    .get();

  return rowToProvider(row);
}

export function deleteProvider(providerId: string): boolean {
  return (
    db.delete(providerAccounts).where(eq(providerAccounts.provider, providerId)).run().changes > 0
  );
}

export function get115Cookie(): string | undefined {
  const cookie = getStoredProvider('115')?.config.cookie;
  return typeof cookie === 'string' ? cookie : undefined;
}

export function getProviderConfig(providerId: string): ProviderConfig {
  return getStoredProvider(providerId)?.config ?? {};
}

/**
 * 只读取 115 的 settings，不解密 credentials。
 * 下载链路每次请求都会判断这个开关，避免无谓的 Cookie 解密开销。
 */
export function get115LocalProxyEnabled(): boolean {
  const row = db
    .select({ settings: providerAccounts.settings })
    .from(providerAccounts)
    .where(eq(providerAccounts.provider, '115'))
    .get();
  const settings = (row?.settings ?? {}) as Record<string, unknown>;
  return settings.localProxy === true;
}
