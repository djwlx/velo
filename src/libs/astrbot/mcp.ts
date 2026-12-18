import type { HttpClient } from './http.js';
import type {
  AstrBotDynamicConfig,
  AstrBotEnabledPatch,
  AstrBotMcpServerConfig,
  AstrBotModelScopeSyncRequest,
} from './models.js';
import { buildJsonInit, encodePathSegment, withQuery } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 MCP 接口。 */
export class McpAPI {
  constructor(private readonly http: HttpClient) {}

  /** List MCP servers */
  listMcpServers<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/mcp/servers', { method: 'GET' }, options);
  }

  /** Add an MCP server */
  createMcpServer<T = unknown>(
    body: AstrBotMcpServerConfig,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/mcp/servers',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Update an MCP server by body name */
  updateMcpServerByName<T = unknown>(
    body: {
      server_name: string;
      config?: AstrBotDynamicConfig;
      enabled?: boolean;
      [key: string]: unknown;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/mcp/servers/by-name',
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete an MCP server by query name */
  deleteMcpServerByName<T = unknown>(
    params: {
      server_name: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/mcp/servers/by-name', params),
      { method: 'DELETE' },
      options,
    );
  }

  /** Enable or disable an MCP server by body name */
  setMcpServerEnabledByName<T = unknown>(
    body: {
      server_name: string;
      enabled: boolean;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/mcp/servers/enabled',
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Test an MCP server connection by body name */
  testMcpServerByName<T = unknown>(
    body: {
      server_name: string;
      mcp_server_config?: AstrBotDynamicConfig;
      config?: AstrBotDynamicConfig;
      [key: string]: unknown;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/mcp/servers/test',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Update an MCP server */
  updateMcpServer<T = unknown>(
    serverName: string,
    body: AstrBotMcpServerConfig,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/mcp/servers/${encodePathSegment(serverName)}`,
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Delete an MCP server */
  deleteMcpServer<T = unknown>(
    serverName: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/mcp/servers/${encodePathSegment(serverName)}`,
      { method: 'DELETE' },
      options,
    );
  }

  /** Enable or disable an MCP server */
  setMcpServerEnabled<T = unknown>(
    serverName: string,
    body: AstrBotEnabledPatch,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/mcp/servers/${encodePathSegment(serverName)}/enabled`,
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Test an MCP server connection */
  testMcpServer<T = unknown>(
    serverName: string,
    body?: {
      mcp_server_config?: Record<string, unknown>;
      [key: string]: unknown;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/mcp/servers/${encodePathSegment(serverName)}/test`,
      buildJsonInit('POST', body),
      options,
    );
  }

  /** Sync MCP servers from ModelScope */
  syncModelScopeMcpServers<T = unknown>(
    body?: AstrBotModelScopeSyncRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/mcp/providers/modelscope/sync',
      buildJsonInit('POST', body),
      options,
    );
  }
}
