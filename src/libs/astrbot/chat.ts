import type { HttpClient } from './http.js';
import type {
  AstrBotChatMessagePatchRequest,
  AstrBotChatMessageRegenerateRequest,
  AstrBotChatProjectRequest,
  AstrBotChatRequest,
  AstrBotChatSessionBatchDeleteRequest,
  AstrBotChatSessionPatchRequest,
  AstrBotChatThreadCreateRequest,
  AstrBotChatThreadMessageRequest,
  AstrBotViewActionRequest,
} from './models.js';
import { buildJsonInit, encodePathSegment, withQuery } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 Chat 接口。 */
export class ChatAPI {
  constructor(private readonly http: HttpClient) {}

  /** Send a webchat message */
  sendChatMessage(
    body: AstrBotChatRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<Response> {
    return this.http.requestRaw(
      '/api/v1/chat',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Open a streaming chat WebSocket */
  openChatWebSocket(
    params: {
      api_key?: string;
      key?: string;
    } = {},
  ): string {
    return this.http.buildWebSocketUrl('/api/v1/chat/ws', params);
  }

  /** List webchat sessions */
  listChatSessions<T = unknown>(
    params: {
      page?: number;
      page_size?: number;
      username?: string;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/chat/sessions', params),
      { method: 'GET' },
      options,
    );
  }

  /** Create a webchat session */
  createChatSession<T = unknown>(
    params: {
      platform_id?: string;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/chat/sessions/new', params),
      { method: 'GET' },
      options,
    );
  }

  /** Delete multiple webchat sessions */
  batchDeleteChatSessions<T = unknown>(
    body: AstrBotChatSessionBatchDeleteRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/chat/sessions/batch-delete',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get a webchat session and its messages */
  getChatSession<T = unknown>(
    sessionId: string,
    params: {
      page?: number;
      page_size?: number;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery(`/api/v1/chat/sessions/${encodePathSegment(sessionId)}`, params),
      { method: 'GET' },
      options,
    );
  }

  /** Update a webchat session */
  updateChatSession<T = unknown>(
    sessionId: string,
    body: AstrBotChatSessionPatchRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/sessions/${encodePathSegment(sessionId)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a webchat session */
  deleteChatSession<T = unknown>(
    sessionId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/sessions/${encodePathSegment(sessionId)}`,
      { method: 'DELETE' },
      options,
    );
  }

  /** Stop active webchat work for a session */
  stopChatSession<T = unknown>(sessionId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/sessions/${encodePathSegment(sessionId)}/stop`,
      { method: 'POST' },
      options,
    );
  }

  /** Resume an active webchat run as an SSE stream */
  resumeChatRun(runId: string, options: AstrBotRequestOptions = {}): Promise<Response> {
    return this.http.requestRaw(
      `/api/v1/chat/runs/${encodePathSegment(runId)}/stream`,
      { method: 'GET' },
      options,
    );
  }

  /** Update the latest user message in a webchat session */
  updateChatMessage<T = unknown>(
    sessionId: string,
    messageId: string,
    body: AstrBotChatMessagePatchRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/sessions/${encodePathSegment(sessionId)}/messages/${encodePathSegment(messageId)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Regenerate a bot message in a webchat session */
  regenerateChatMessage(
    sessionId: string,
    messageId: string,
    body?: AstrBotChatMessageRegenerateRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<Response> {
    return this.http.requestRaw(
      `/api/v1/chat/sessions/${encodePathSegment(sessionId)}/messages/${encodePathSegment(messageId)}/regenerate`,
      buildJsonInit('POST', body),
      options,
    );
  }

  /** List chat-selectable configuration profiles */
  listChatConfigs<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/chat/configs', { method: 'GET' }, options);
  }

  /** Create or reuse a side thread from a webchat message */
  createChatThread<T = unknown>(
    body: AstrBotChatThreadCreateRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/chat/threads',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get a webchat side thread */
  getChatThread<T = unknown>(threadId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/threads/${encodePathSegment(threadId)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Delete a webchat side thread */
  deleteChatThread<T = unknown>(threadId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/threads/${encodePathSegment(threadId)}`,
      { method: 'DELETE' },
      options,
    );
  }

  /** Send a message inside a webchat side thread */
  sendChatThreadMessage(
    threadId: string,
    body: AstrBotChatThreadMessageRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<Response> {
    return this.http.requestRaw(
      `/api/v1/chat/threads/${encodePathSegment(threadId)}/messages`,
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** List ChatUI projects */
  listChatProjects<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/chat/projects', { method: 'GET' }, options);
  }

  /** Create a ChatUI project */
  createChatProject<T = unknown>(
    body: AstrBotChatProjectRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/chat/projects',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get a ChatUI project */
  getChatProject<T = unknown>(projectId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/projects/${encodePathSegment(projectId)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Update a ChatUI project */
  updateChatProject<T = unknown>(
    projectId: string,
    body: AstrBotChatProjectRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/projects/${encodePathSegment(projectId)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete a ChatUI project */
  deleteChatProject<T = unknown>(
    projectId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/projects/${encodePathSegment(projectId)}`,
      { method: 'DELETE' },
      options,
    );
  }

  /** List sessions in a ChatUI project */
  listChatProjectSessions<T = unknown>(
    projectId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/projects/${encodePathSegment(projectId)}/sessions`,
      { method: 'GET' },
      options,
    );
  }

  /** List files in a ChatUI project workspace directory */
  listChatProjectWorkspaceFiles<T = unknown>(
    projectId: string,
    params: {
      path?: string;
      session_id?: string;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery(`/api/v1/chat/projects/${encodePathSegment(projectId)}/workspace/files`, params),
      { method: 'GET' },
      options,
    );
  }

  /** Read a file in a ChatUI project workspace */
  getChatProjectWorkspaceFile<T = unknown>(
    projectId: string,
    params: {
      path: string;
      session_id?: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery(`/api/v1/chat/projects/${encodePathSegment(projectId)}/workspace/file`, params),
      { method: 'GET' },
      options,
    );
  }

  /** Download a file from a ChatUI project workspace */
  downloadChatProjectWorkspaceFile(
    projectId: string,
    params: {
      path: string;
      session_id?: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<Blob> {
    return this.http.requestBlob(
      withQuery(
        `/api/v1/chat/projects/${encodePathSegment(projectId)}/workspace/file/download`,
        params,
      ),
      { method: 'GET' },
      options,
    );
  }

  /** Add a session to a ChatUI project */
  addChatProjectSession<T = unknown>(
    projectId: string,
    sessionId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/projects/${encodePathSegment(projectId)}/sessions/${encodePathSegment(sessionId)}`,
      { method: 'POST' },
      options,
    );
  }

  /** Remove a session from its ChatUI project */
  removeChatProjectSession<T = unknown>(
    sessionId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/projects/sessions/${encodePathSegment(sessionId)}`,
      { method: 'DELETE' },
      options,
    );
  }

  /** List registered workbench launcher views */
  listWorkbenchViews<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/chat/workbench/views', { method: 'GET' }, options);
  }

  /** Get a registered workbench view entry */
  getWorkbenchView<T = unknown>(
    pluginName: string,
    viewName: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/workbench/views/${encodePathSegment(pluginName)}/${encodePathSegment(viewName)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Get Chat View */
  getChatView<T = unknown>(viewId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/views/${encodePathSegment(viewId)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Run Chat View Action */
  runChatViewAction<T = unknown>(
    viewId: string,
    body: AstrBotViewActionRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/views/${encodePathSegment(viewId)}/actions`,
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get Chat View Action */
  getChatViewAction<T = unknown>(
    viewId: string,
    interactionId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/chat/views/${encodePathSegment(viewId)}/actions/${encodePathSegment(interactionId)}`,
      { method: 'GET' },
      options,
    );
  }
}
