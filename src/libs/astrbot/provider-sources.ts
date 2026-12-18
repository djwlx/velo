import type { HttpClient } from './http.js';
import type {
  AstrBotDynamicConfig,
  AstrBotProviderCapability,
  AstrBotProviderSourceConfigRequest,
} from './models.js';
import { encodePathSegment, withQuery } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 Provider Sources 接口。 */
export class ProviderSourcesAPI {
  constructor(private readonly http: HttpClient) {}

  /** List provider sources */
  listProviderSources<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/provider-sources', { method: 'GET' }, options);
  }

  /** Create a provider source */
  createProviderSource<T = unknown>(
    body: AstrBotProviderSourceConfigRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/provider-sources',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get a provider source by query ID */
  getProviderSourceById<T = unknown>(
    params: {
      source_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/provider-sources/by-id', params),
      { method: 'GET' },
      options,
    );
  }

  /** Update a provider source by body ID */
  upsertProviderSourceById<T = unknown>(
    body: {
      source_id: string;
      config: AstrBotDynamicConfig;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/provider-sources/by-id',
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a provider source by query ID */
  deleteProviderSourceById<T = unknown>(
    params: {
      source_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/provider-sources/by-id', params),
      { method: 'DELETE' },
      options,
    );
  }

  /** List models available from a provider source by query ID */
  listProviderSourceModelsById<T = unknown>(
    params: {
      source_id: string;
      capability?: AstrBotProviderCapability;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/provider-sources/models', params),
      { method: 'GET' },
      options,
    );
  }

  /** Get a provider source */
  getProviderSource<T = unknown>(
    sourceId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/provider-sources/${encodePathSegment(sourceId)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Update a provider source or create it if missing */
  upsertProviderSource<T = unknown>(
    sourceId: string,
    body: AstrBotProviderSourceConfigRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/provider-sources/${encodePathSegment(sourceId)}`,
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a provider source and providers that reference it */
  deleteProviderSource<T = unknown>(
    sourceId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/provider-sources/${encodePathSegment(sourceId)}`,
      { method: 'DELETE' },
      options,
    );
  }

  /** List models available from a provider source */
  listProviderSourceModels<T = unknown>(
    sourceId: string,
    params: {
      capability?: AstrBotProviderCapability;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery(`/api/v1/provider-sources/${encodePathSegment(sourceId)}/models`, params),
      { method: 'GET' },
      options,
    );
  }
}
