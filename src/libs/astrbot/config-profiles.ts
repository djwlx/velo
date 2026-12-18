import type { HttpClient } from './http.js';
import type {
  AstrBotCreateConfigProfileRequest,
  AstrBotDynamicConfig,
  AstrBotRenameRequest,
} from './models.js';
import { encodePathSegment } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 Config Profiles 接口。 */
export class ConfigProfilesAPI {
  constructor(private readonly http: HttpClient) {}

  /** Get the configuration profile schema */
  getConfigProfileSchema<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/config-profiles/schema', { method: 'GET' }, options);
  }

  /** List configuration profiles */
  listConfigProfiles<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/config-profiles', { method: 'GET' }, options);
  }

  /** Create a configuration profile */
  createConfigProfile<T = unknown>(
    body: AstrBotCreateConfigProfileRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/config-profiles',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get a configuration profile */
  getConfigProfile<T = unknown>(configId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/config-profiles/${encodePathSegment(configId)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Replace a configuration profile */
  updateConfigProfileContent<T = unknown>(
    configId: string,
    body: AstrBotDynamicConfig,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/config-profiles/${encodePathSegment(configId)}`,
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Rename a configuration profile */
  renameConfigProfile<T = unknown>(
    configId: string,
    body: AstrBotRenameRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/config-profiles/${encodePathSegment(configId)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a configuration profile */
  deleteConfigProfile<T = unknown>(
    configId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/config-profiles/${encodePathSegment(configId)}`,
      { method: 'DELETE' },
      options,
    );
  }
}
