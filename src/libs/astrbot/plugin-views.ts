import type { HttpClient } from './http.js';
import type { AstrBotDynamicConfig } from './models.js';
import { buildJsonInit, buildMixedInit, encodePathSegment, withQuery } from './request.js';
import type { AstrBotRequestOptions } from './types.js';

/** AstrBot OpenAPI v1 Plugin Views 接口。 */
export class PluginViewsAPI {
  constructor(private readonly http: HttpClient) {}

  /** List plugin views by query ID */
  listPluginViewsById<T = unknown>(
    params: {
      plugin_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/plugins/views', params),
      { method: 'GET' },
      options,
    );
  }

  /** List plugin views by query ID (alias of /plugins/views) */
  listPluginPagesById<T = unknown>(
    params: {
      plugin_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/plugins/pages', params),
      { method: 'GET' },
      options,
    );
  }

  /** Get plugin view entry HTML by query ID */
  getPluginViewById(
    params: {
      plugin_id: string;
      page_name: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<string> {
    return this.http.requestText(
      withQuery('/api/v1/plugins/view', params),
      { method: 'GET' },
      options,
    );
  }

  /** Get plugin view entry HTML by query ID (alias of /plugins/view) */
  getPluginPageById(
    params: {
      plugin_id: string;
      page_name: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<string> {
    return this.http.requestText(
      withQuery('/api/v1/plugins/page', params),
      { method: 'GET' },
      options,
    );
  }

  /** List plugin views */
  listPluginViews<T = unknown>(pluginId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/views`,
      { method: 'GET' },
      options,
    );
  }

  /** List plugin views (alias of /plugins/{plugin_id}/views) */
  listPluginPages<T = unknown>(pluginId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/pages`,
      { method: 'GET' },
      options,
    );
  }

  /** Get plugin view entry HTML */
  getPluginView(
    pluginId: string,
    viewName: string,
    options: AstrBotRequestOptions = {},
  ): Promise<string> {
    return this.http.requestText(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/views/${encodePathSegment(viewName)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Get plugin view entry HTML (alias of /plugins/{plugin_id}/views/{view_name}) */
  getPluginPage(
    pluginId: string,
    viewName: string,
    options: AstrBotRequestOptions = {},
  ): Promise<string> {
    return this.http.requestText(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/pages/${encodePathSegment(viewName)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Get the plugin page bridge SDK */
  getPluginPageBridgeSdk(options: AstrBotRequestOptions = {}): Promise<string> {
    return this.http.requestText('/api/v1/plugins/page-bridge-sdk.js', { method: 'GET' }, options);
  }

  /** Proxy a plugin extension GET route */
  getPluginExtensionRoute<T = unknown>(
    pluginPath: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/extensions/${encodePathSegment(pluginPath)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Proxy a plugin extension POST route */
  postPluginExtensionRoute<T = unknown>(
    pluginPath: string,
    body?: AstrBotDynamicConfig | FormData,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/extensions/${encodePathSegment(pluginPath)}`,
      buildMixedInit('POST', body),
      options,
    );
  }

  /** Proxy a plugin extension PUT route */
  putPluginExtensionRoute<T = unknown>(
    pluginPath: string,
    body?: AstrBotDynamicConfig,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/extensions/${encodePathSegment(pluginPath)}`,
      buildJsonInit('PUT', body),
      options,
    );
  }

  /** Proxy a plugin extension PATCH route */
  patchPluginExtensionRoute<T = unknown>(
    pluginPath: string,
    body?: AstrBotDynamicConfig,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/extensions/${encodePathSegment(pluginPath)}`,
      buildJsonInit('PATCH', body),
      options,
    );
  }

  /** Proxy a plugin extension DELETE route */
  deletePluginExtensionRoute<T = unknown>(
    pluginPath: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/extensions/${encodePathSegment(pluginPath)}`,
      { method: 'DELETE' },
      options,
    );
  }
}
