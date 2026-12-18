import type { HttpClient } from './http.js';
import type { AstrBotDynamicConfig } from './models.js';
import type { AstrBotRequestOptions } from './types.js';

/** 系统配置相关接口。 */
export class SystemAPI {
  constructor(private readonly http: HttpClient) {}

  getConfigSchema<T = Record<string, unknown>>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/system-config/schema', { method: 'GET' }, options);
  }

  getConfig<T = Record<string, unknown>>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/system-config', { method: 'GET' }, options);
  }

  /** 替换系统配置。需要 `config` scope。 */
  updateConfig<T = Record<string, unknown>>(
    body: AstrBotDynamicConfig,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/system-config',
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** 获取带运行时信息的系统配置元数据。需要 `config` scope。 */
  getConfigRuntime<T = Record<string, unknown>>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/system-config/runtime', { method: 'GET' }, options);
  }
}
