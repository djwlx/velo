import type { HttpClient } from './http.js';
import type {
  AstrBotBotCleanupTarget,
  AstrBotBotConfigRequest,
  AstrBotBotRegistrationRequest,
  AstrBotDynamicConfig,
  AstrBotEnabledPatch,
} from './models.js';
import { encodePathSegment, withQuery } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 Bots 接口。 */
export class BotsAPI {
  constructor(private readonly http: HttpClient) {}

  /** List configurable bot types and their schemas */
  listBotTypes<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/bot-types', { method: 'GET' }, options);
  }

  /** Run a bot type registration flow action */
  registerBotType<T = unknown>(
    botType: string,
    body: AstrBotBotRegistrationRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/bot-types/${encodePathSegment(botType)}/registration`,
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** List created bots and their configurations */
  listBots<T = unknown>(
    params: {
      enabled?: boolean;
      type?: string;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(withQuery('/api/v1/bots', params), { method: 'GET' }, options);
  }

  /** Create a bot from configuration */
  createBot<T = unknown>(
    body: AstrBotBotConfigRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/bots',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** List runtime status for all bots */
  listBotStats<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/bots/stats', { method: 'GET' }, options);
  }

  /** Get a bot configuration by query ID */
  getBotById<T = unknown>(
    params: {
      bot_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/bots/by-id', params),
      { method: 'GET' },
      options,
    );
  }

  /** Replace a bot configuration by body ID */
  updateBotById<T = unknown>(
    body: {
      bot_id: string;
      config: AstrBotDynamicConfig;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/bots/by-id',
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a bot by query ID */
  deleteBotById<T = unknown>(
    params: {
      bot_id: string;
      cleanup?: AstrBotBotCleanupTarget[];
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/bots/by-id', params),
      { method: 'DELETE' },
      options,
    );
  }

  /** Enable or disable a bot by body ID */
  setBotEnabledById<T = unknown>(
    body: {
      bot_id: string;
      enabled: boolean;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/bots/enabled',
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Test a bot registration or connection by body ID */
  testBotById<T = unknown>(
    body: {
      bot_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/bots/test',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get a bot configuration */
  getBot<T = unknown>(botId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/bots/${encodePathSegment(botId)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Replace a bot configuration */
  updateBot<T = unknown>(
    botId: string,
    body: AstrBotBotConfigRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/bots/${encodePathSegment(botId)}`,
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a bot */
  deleteBot<T = unknown>(
    botId: string,
    params: {
      cleanup?: AstrBotBotCleanupTarget[];
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery(`/api/v1/bots/${encodePathSegment(botId)}`, params),
      { method: 'DELETE' },
      options,
    );
  }

  /** Enable or disable a bot */
  setBotEnabled<T = unknown>(
    botId: string,
    body: AstrBotEnabledPatch,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/bots/${encodePathSegment(botId)}/enabled`,
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Test a bot registration or connection */
  testBot<T = unknown>(botId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/bots/${encodePathSegment(botId)}/test`,
      { method: 'POST' },
      options,
    );
  }
}
