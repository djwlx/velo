import type { HttpClient } from './http.js';
import type {
  AstrBotConfigRouteUpsertRequest,
  AstrBotConfigRoutesReplaceRequest,
} from './models.js';
import { encodePathSegment } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 Bot Config Routes 接口。 */
export class ConfigRoutesAPI {
  constructor(private readonly http: HttpClient) {}

  /** List UMO to configuration profile bindings */
  listConfigRoutes<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/config-routes', { method: 'GET' }, options);
  }

  /** Replace all UMO to configuration profile bindings */
  replaceConfigRoutes<T = unknown>(
    body: AstrBotConfigRoutesReplaceRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/config-routes',
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Bind a UMO to a configuration profile */
  upsertConfigRoute<T = unknown>(
    umo: string,
    body: AstrBotConfigRouteUpsertRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/config-routes/${encodePathSegment(umo)}`,
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Remove a UMO configuration profile binding */
  deleteConfigRoute<T = unknown>(umo: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/config-routes/${encodePathSegment(umo)}`,
      { method: 'DELETE' },
      options,
    );
  }
}
