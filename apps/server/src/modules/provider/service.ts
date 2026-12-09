import { ErrorCode } from '@velo/shared';
import type { Handler } from 'hono';

import { fail, success } from '../../utils/response.js';
import { getProviderDefinition, PROVIDER_DEFINITIONS } from './definitions.js';
import { deleteProvider, getStoredProvider, saveProvider } from './repository.js';
import type { ProviderConfig, StoredProvider } from './repository.js';

export type ProviderView = {
  provider: string;
  configured: boolean;
  config: ProviderConfig;
  configuredFields: string[];
  updatedAt: string | null;
};

function toProviderView(providerId: string, provider: StoredProvider | undefined): ProviderView {
  const definition = getProviderDefinition(providerId);
  if (!provider || !definition) {
    return {
      provider: providerId,
      configured: false,
      config: {},
      configuredFields: [],
      updatedAt: null,
    };
  }

  const config: ProviderConfig = {};
  const configuredFields: string[] = [];

  for (const field of definition.fields) {
    const value = provider.config[field.key];
    if (field.secret) {
      if (typeof value === 'string' && value) configuredFields.push(field.key);
      continue;
    }
    const resolved = value ?? field.default;
    if (resolved !== undefined) config[field.key] = resolved;
  }

  return {
    provider: definition.id,
    configured: true,
    config,
    configuredFields,
    updatedAt: provider.updatedAt,
  };
}

export const getProvidersHandler: Handler = (c) =>
  c.json(
    success({
      providers: PROVIDER_DEFINITIONS,
      accounts: PROVIDER_DEFINITIONS.map((definition) =>
        toProviderView(definition.id, getStoredProvider(definition.id)),
      ),
    }),
  );

function normalizeConfig(
  providerId: string,
  input: Record<string, unknown>,
): ProviderConfig | undefined {
  const definition = getProviderDefinition(providerId);
  if (!definition) return undefined;

  const existing = getStoredProvider(providerId)?.config ?? {};
  const config: ProviderConfig = {};

  for (const field of definition.fields) {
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

export const saveProviderHandler: Handler = async (c) => {
  const providerId = c.req.param('provider') ?? '';
  if (!getProviderDefinition(providerId)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }

  const body = await c.req.json<{ config?: unknown }>();
  if (!body.config || typeof body.config !== 'object' || Array.isArray(body.config)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }

  const config = normalizeConfig(providerId, body.config as Record<string, unknown>);
  if (!config) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }

  const provider = saveProvider(providerId, config);
  return c.json(success(toProviderView(providerId, provider)));
};

export const deleteProviderHandler: Handler = (c) => {
  const providerId = c.req.param('provider') ?? '';
  if (!getProviderDefinition(providerId)) {
    return c.json(fail('invalidRequest', ErrorCode.ValidationFailed), 400);
  }

  const removed = deleteProvider(providerId);
  return c.json(success({ provider: providerId, removed }));
};
