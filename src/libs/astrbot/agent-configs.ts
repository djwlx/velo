import type { HttpClient } from './http.js';
import type { AstrBotAgentConfigRequest } from './models.js';
import { encodePathSegment } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 Agent Configurations 接口。 */
export class AgentConfigsAPI {
  constructor(private readonly http: HttpClient) {}

  /** List reusable agent configurations */
  listAgentConfigs<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/agent-configs', { method: 'GET' }, options);
  }

  /** Create an agent configuration */
  createAgentConfig<T = unknown>(
    body: AstrBotAgentConfigRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/agent-configs',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get an agent configuration */
  getAgentConfig<T = unknown>(configId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/agent-configs/${encodePathSegment(configId)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Update an agent configuration */
  updateAgentConfig<T = unknown>(
    configId: string,
    body: AstrBotAgentConfigRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/agent-configs/${encodePathSegment(configId)}`,
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete an unreferenced agent configuration */
  deleteAgentConfig<T = unknown>(
    configId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/agent-configs/${encodePathSegment(configId)}`,
      { method: 'DELETE' },
      options,
    );
  }

  /** List registered callable agent runtimes */
  listAgentRuntimes<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/agent-runtimes', { method: 'GET' }, options);
  }
}
