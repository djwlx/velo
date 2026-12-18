import type { HttpClient } from './http.js';
import type {
  AstrBotSessionGroupRequest,
  AstrBotSessionRuleRequest,
  AstrBotUmoListRequest,
} from './models.js';
import { encodePathSegment, withQuery } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 Sessions 接口。 */
export class SessionsAPI {
  constructor(private readonly http: HttpClient) {}

  /** List active and known UMOs */
  listActiveUmos<T = unknown>(
    params: {
      platform_id?: string;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/sessions/active-umos', params),
      { method: 'GET' },
      options,
    );
  }

  /** Search known senders with source session names */
  listSessionSenders<T = unknown>(
    params: {
      page?: number;
      sender_ids?: string[];
      search?: string;
      limit?: number;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/sessions/senders', params),
      { method: 'GET' },
      options,
    );
  }

  /** Read session overrides and inherited profile values */
  getSessionOverrides<T = unknown>(
    params: {
      umo: string;
      profile_id?: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/sessions/overrides', params),
      { method: 'GET' },
      options,
    );
  }

  /** List session rules */
  listSessionRules<T = unknown>(
    params: {
      page?: number;
      page_size?: number;
      search?: string;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/sessions/rules', params),
      { method: 'GET' },
      options,
    );
  }

  /** Update or create a session rule */
  upsertSessionRule<T = unknown>(
    body: AstrBotSessionRuleRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/sessions/rules',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete one or more session rules */
  deleteSessionRules<T = unknown>(
    body: AstrBotUmoListRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/sessions/rules/delete',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** List session groups */
  listSessionGroups<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/session-groups', { method: 'GET' }, options);
  }

  /** Create a session group */
  createSessionGroup<T = unknown>(
    body: AstrBotSessionGroupRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/session-groups',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Update a session group */
  updateSessionGroup<T = unknown>(
    groupId: string,
    body: AstrBotSessionGroupRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/session-groups/${encodePathSegment(groupId)}`,
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a session group */
  deleteSessionGroup<T = unknown>(
    groupId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/session-groups/${encodePathSegment(groupId)}`,
      { method: 'DELETE' },
      options,
    );
  }
}
