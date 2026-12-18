import type { HttpClient } from './http.js';
import type {
  AstrBotConversationBatchDeleteRequest,
  AstrBotConversationExportRequest,
  AstrBotConversationMessagesReplaceRequest,
  AstrBotConversationPatchRequest,
} from './models.js';
import { encodePathSegment, withQuery } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 Conversations 接口。 */
export class ConversationsAPI {
  constructor(private readonly http: HttpClient) {}

  /** List conversation history data */
  listConversations<T = unknown>(
    params: {
      page?: number;
      page_size?: number;
      platform_id?: string;
      user_id?: string;
      search?: string;
      platforms?: string;
      message_types?: string;
      exclude_ids?: string;
      exclude_platforms?: string;
      keyword?: string;
      umo?: string;
      sort_by?: 'created_at' | 'updated_at';
      sort_order?: 'asc' | 'desc';
      group_by_session?: boolean;
      group_webchat?: boolean;
      include_history?: boolean;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/conversations', params),
      { method: 'GET' },
      options,
    );
  }

  /** List available conversation filters */
  getConversationFilterOptions<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/conversations/filter-options', { method: 'GET' }, options);
  }

  /** Delete multiple conversations */
  batchDeleteConversations<T = unknown>(
    body: AstrBotConversationBatchDeleteRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/conversations/batch-delete',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get conversation details and messages */
  getConversation<T = unknown>(
    conversationId: string,
    params: {
      user_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery(`/api/v1/conversations/${encodePathSegment(conversationId)}`, params),
      { method: 'GET' },
      options,
    );
  }

  /** Update conversation metadata */
  updateConversation<T = unknown>(
    conversationId: string,
    params: {
      user_id: string;
    },
    body: AstrBotConversationPatchRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery(`/api/v1/conversations/${encodePathSegment(conversationId)}`, params),
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a conversation */
  deleteConversation<T = unknown>(
    conversationId: string,
    params: {
      user_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery(`/api/v1/conversations/${encodePathSegment(conversationId)}`, params),
      { method: 'DELETE' },
      options,
    );
  }

  /** Replace conversation message history */
  replaceConversationMessages<T = unknown>(
    conversationId: string,
    params: {
      user_id: string;
    },
    body: AstrBotConversationMessagesReplaceRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery(`/api/v1/conversations/${encodePathSegment(conversationId)}/messages`, params),
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Export conversations */
  exportConversations(
    body: AstrBotConversationExportRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<Response> {
    return this.http.requestRaw(
      '/api/v1/conversations/export',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }
}
