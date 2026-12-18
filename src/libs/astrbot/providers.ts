import type { HttpClient } from './http.js';
import type {
  AstrBotDynamicConfig,
  AstrBotEnabledPatch,
  AstrBotProviderCapability,
  AstrBotProviderConfigRequest,
} from './models.js';
import { buildJsonInit, encodePathSegment, withQuery } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 Providers 接口。 */
export class ProvidersAPI {
  constructor(private readonly http: HttpClient) {}

  /** Get the overall provider configuration schema */
  getProviderSchema<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/providers/schema', { method: 'GET' }, options);
  }

  /** List providers under a provider source by query ID */
  listProvidersBySourceId<T = unknown>(
    params: {
      source_id: string;
      capability?: AstrBotProviderCapability;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/provider-sources/providers', params),
      { method: 'GET' },
      options,
    );
  }

  /** Create a provider under a provider source by body ID */
  createProviderInSourceById<T = unknown>(
    body: {
      source_id: string;
      config: AstrBotDynamicConfig;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/provider-sources/providers',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** List providers under a provider source */
  listProvidersBySource<T = unknown>(
    sourceId: string,
    params: {
      capability?: AstrBotProviderCapability;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery(`/api/v1/provider-sources/${encodePathSegment(sourceId)}/providers`, params),
      { method: 'GET' },
      options,
    );
  }

  /** Create a provider under a provider source */
  createProviderInSource<T = unknown>(
    sourceId: string,
    body: AstrBotProviderConfigRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/provider-sources/${encodePathSegment(sourceId)}/providers`,
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** List providers by capability or source */
  listProviders<T = unknown>(
    params: {
      capability?: AstrBotProviderCapability;
      source_id?: string;
      enabled?: boolean;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(withQuery('/api/v1/providers', params), { method: 'GET' }, options);
  }

  /** Create a standalone provider */
  createProvider<T = unknown>(
    body: AstrBotProviderConfigRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/providers',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get a provider configuration by query ID */
  getProviderById<T = unknown>(
    params: {
      provider_id: string;
      merged?: boolean;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/providers/by-id', params),
      { method: 'GET' },
      options,
    );
  }

  /** Replace a provider configuration by body ID */
  updateProviderById<T = unknown>(
    body: {
      provider_id: string;
      config: AstrBotDynamicConfig;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/providers/by-id',
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a provider by query ID */
  deleteProviderById<T = unknown>(
    params: {
      provider_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/providers/by-id', params),
      { method: 'DELETE' },
      options,
    );
  }

  /** Enable or disable a provider by body ID */
  setProviderEnabledById<T = unknown>(
    body: {
      provider_id: string;
      enabled: boolean;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/providers/enabled',
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Test a provider by body ID */
  testProviderById<T = unknown>(
    body: {
      provider_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/providers/test',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Probe embedding dimension for a provider by body ID */
  getProviderEmbeddingDimensionById<T = unknown>(
    body: {
      provider_id: string;
      provider_config?: AstrBotDynamicConfig;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/providers/embedding-dimension',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get a provider configuration */
  getProvider<T = unknown>(
    providerId: string,
    params: {
      merged?: boolean;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery(`/api/v1/providers/${encodePathSegment(providerId)}`, params),
      { method: 'GET' },
      options,
    );
  }

  /** Replace a provider configuration */
  updateProvider<T = unknown>(
    providerId: string,
    body: AstrBotProviderConfigRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/providers/${encodePathSegment(providerId)}`,
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a provider */
  deleteProvider<T = unknown>(
    providerId: string,
    body?: AstrBotDynamicConfig,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/providers/${encodePathSegment(providerId)}`,
      buildJsonInit('DELETE', body),
      options,
    );
  }

  /** Enable or disable a provider */
  setProviderEnabled<T = unknown>(
    providerId: string,
    body: AstrBotEnabledPatch,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/providers/${encodePathSegment(providerId)}/enabled`,
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Test a provider */
  testProvider<T = unknown>(providerId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/providers/${encodePathSegment(providerId)}/test`,
      { method: 'POST' },
      options,
    );
  }

  /** Probe embedding dimension for a provider */
  getProviderEmbeddingDimension<T = unknown>(
    providerId: string,
    body?: AstrBotDynamicConfig,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/providers/${encodePathSegment(providerId)}/embedding-dimension`,
      buildJsonInit('POST', body),
      options,
    );
  }
}
