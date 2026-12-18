import type { HttpClient } from './http.js';
import type { AstrBotPluginSourceRequest } from './models.js';
import { encodePathSegment, withQuery } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 Plugin Sources 接口。 */
export class PluginSourcesAPI {
  constructor(private readonly http: HttpClient) {}

  /** List plugin sources */
  listPluginSources<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/plugin-sources', { method: 'GET' }, options);
  }

  /** Add a plugin source */
  createPluginSource<T = unknown>(
    body: AstrBotPluginSourceRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/plugin-sources',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Replace plugin sources */
  replacePluginSources<T = unknown>(
    body: {
      sources: AstrBotPluginSourceRequest[];
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/plugin-sources',
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a plugin source */
  deletePluginSource<T = unknown>(
    sourceId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugin-sources/${encodePathSegment(sourceId)}`,
      { method: 'DELETE' },
      options,
    );
  }

  /** Delete a plugin source by query ID */
  deletePluginSourceById<T = unknown>(
    params: {
      source_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/plugin-sources/by-id', params),
      { method: 'DELETE' },
      options,
    );
  }
}
