import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { fail, success } from '../../utils/response.js';
import { ACCOUNT_PROVIDERS, getAccountProvider } from './providers.js';
import {
  deleteAccount,
  getStoredAccount,
  saveAccount,
  type AccountConfig,
  type StoredAccount,
} from './repository.js';

export type AccountView = {
  provider: string;
  configured: boolean;
  config: AccountConfig;
  configuredFields: string[];
  updatedAt: string | null;
};

function toAccountView(
  providerId: string,
  account: StoredAccount | undefined,
): AccountView {
  const provider = getAccountProvider(providerId);
  if (!account || !provider) {
    return {
      provider: providerId,
      configured: false,
      config: {},
      configuredFields: [],
      updatedAt: null,
    };
  }

  const config: AccountConfig = {};
  const configuredFields: string[] = [];

  for (const field of provider.fields) {
    const value = account.config[field.key];
    if (field.secret) {
      if (typeof value === 'string' && value) configuredFields.push(field.key);
      continue;
    }
    const resolved = value ?? field.default;
    if (resolved !== undefined) config[field.key] = resolved;
  }

  return {
    provider: provider.id,
    configured: true,
    config,
    configuredFields,
    updatedAt: account.updatedAt,
  };
}

export const getAccountsHandler: Handler = (c) =>
  c.json(
    success({
      providers: ACCOUNT_PROVIDERS,
      accounts: ACCOUNT_PROVIDERS.map((provider) =>
        toAccountView(provider.id, getStoredAccount(provider.id)),
      ),
    }),
  );

function normalizeConfig(
  providerId: string,
  input: Record<string, unknown>,
): AccountConfig | undefined {
  const provider = getAccountProvider(providerId);
  if (!provider) return undefined;

  const existing = getStoredAccount(providerId)?.config ?? {};
  const config: AccountConfig = {};

  for (const field of provider.fields) {
    const raw = input[field.key];

    if (field.secret) {
      if (typeof raw === 'string') {
        const value = raw.trim();
        if (value) config[field.key] = value;
      } else if (raw !== undefined) {
        return undefined;
      }
      const resolved = config[field.key] ?? existing[field.key];
      if (field.required && (typeof resolved !== 'string' || !resolved)) {
        return undefined;
      }
      continue;
    }

    if (raw === undefined) {
      const resolved = existing[field.key] ?? field.default;
      if (resolved !== undefined) config[field.key] = resolved;
      if (field.required && resolved === undefined) return undefined;
      continue;
    }

    if (field.type === 'boolean') {
      if (typeof raw !== 'boolean') return undefined;
      config[field.key] = raw;
    } else if (field.type === 'number') {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
      config[field.key] = raw;
    } else {
      if (typeof raw !== 'string') return undefined;
      const value = raw.trim();
      if (field.required && !value) return undefined;
      config[field.key] = value;
    }
  }

  return config;
}

export const saveAccountHandler: Handler = async (c) => {
  const providerId = c.req.param('provider') ?? '';
  if (!getAccountProvider(providerId)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }

  const body = await c.req.json<{ config?: unknown }>();
  if (
    !body.config ||
    typeof body.config !== 'object' ||
    Array.isArray(body.config)
  ) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }

  const config = normalizeConfig(providerId, body.config as Record<string, unknown>);
  if (!config) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }

  const account = saveAccount(providerId, config);
  return c.json(success(toAccountView(providerId, account)));
};

export const deleteAccountHandler: Handler = (c) => {
  const providerId = c.req.param('provider') ?? '';
  if (!getAccountProvider(providerId)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }

  const removed = deleteAccount(providerId);
  return c.json(success({ provider: providerId, removed }));
};
