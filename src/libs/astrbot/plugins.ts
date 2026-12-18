import type { HttpClient } from './http.js';
import type {
  AstrBotDynamicConfig,
  AstrBotEnabledPatch,
  AstrBotPluginBatchUpdateRequest,
  AstrBotPluginConfigFileDeleteRequest,
  AstrBotPluginRepositoryInstallRequest,
  AstrBotPluginSourceBindRequest,
  AstrBotPluginUpdateRequest,
  AstrBotPluginUrlInstallRequest,
  AstrBotPluginValidateRepoRequest,
  AstrBotPluginVersionSupportRequest,
} from './models.js';
import { buildJsonInit, encodePathSegment, toFormData, withQuery } from './request.js';
import type {
  AstrBotMultipartFields,
  AstrBotMultipartFile,
  AstrBotRequestOptions,
} from './types.js';

/** AstrBot OpenAPI v1 Plugins 接口。 */
export class PluginsAPI {
  constructor(private readonly http: HttpClient) {}

  /** List installed plugins */
  listPlugins<T = unknown>(
    params: {
      include_reserved?: boolean;
      enabled?: boolean;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(withQuery('/api/v1/plugins', params), { method: 'GET' }, options);
  }

  /** Get plugin details by query ID */
  getPluginById<T = unknown>(
    params: {
      plugin_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/plugins/by-id', params),
      { method: 'GET' },
      options,
    );
  }

  /** Uninstall a plugin by query ID */
  uninstallPluginById<T = unknown>(
    params: {
      plugin_id: string;
    },
    body?: {
      delete_config?: boolean;
      delete_data?: boolean;
      [key: string]: unknown;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/plugins/by-id', params),
      buildJsonInit('DELETE', body),
      options,
    );
  }

  /** Get plugin configuration by query ID */
  getPluginConfigById<T = unknown>(
    params: {
      plugin_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/plugins/config', params),
      { method: 'GET' },
      options,
    );
  }

  /** Save plugin configuration by body ID */
  updatePluginConfigById<T = unknown>(
    body: {
      plugin_id: string;
      config: AstrBotDynamicConfig;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/plugins/config',
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get plugin configuration schema by query ID */
  getPluginConfigSchemaById<T = unknown>(
    params: {
      plugin_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/plugins/config/schema', params),
      { method: 'GET' },
      options,
    );
  }

  /** List uploaded files for a plugin file configuration item by query ID */
  listPluginConfigFilesById<T = unknown>(
    params: {
      plugin_id: string;
      config_key: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/plugins/config-files', params),
      { method: 'GET' },
      options,
    );
  }

  /** Upload files for a plugin file configuration item by query ID */
  uploadPluginConfigFilesById<T = unknown>(
    params: {
      plugin_id: string;
      config_key: string;
    },
    body: AstrBotMultipartFields,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/plugins/config-files', params),
      { method: 'POST', body: toFormData(body) },
      options,
    );
  }

  /** Delete a plugin file configuration upload by query ID */
  deletePluginConfigFileById<T = unknown>(
    params: {
      plugin_id: string;
    },
    body: AstrBotPluginConfigFileDeleteRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/plugins/config-files', params),
      { method: 'DELETE', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get plugin README content by query ID */
  getPluginReadmeById(
    params: {
      plugin_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<string> {
    return this.http.requestText(
      withQuery('/api/v1/plugins/readme', params),
      { method: 'GET' },
      options,
    );
  }

  /** Get plugin CHANGELOG content by query ID */
  getPluginChangelogById(
    params: {
      plugin_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<string> {
    return this.http.requestText(
      withQuery('/api/v1/plugins/changelog', params),
      { method: 'GET' },
      options,
    );
  }

  /** Reload a plugin by body ID */
  reloadPluginById<T = unknown>(
    body: {
      plugin_id: string;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/plugins/reload',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Enable or disable a plugin by body ID */
  setPluginEnabledById<T = unknown>(
    body: {
      plugin_id: string;
      enabled: boolean;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/plugins/enabled',
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get plugin details */
  getPlugin<T = unknown>(
    pluginId: string,
    body?: {
      delete_config?: boolean;
      delete_data?: boolean;
      [key: string]: unknown;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}`,
      buildJsonInit('GET', body),
      options,
    );
  }

  /** Uninstall a plugin */
  uninstallPlugin<T = unknown>(
    pluginId: string,
    body?: {
      delete_config?: boolean;
      delete_data?: boolean;
      [key: string]: unknown;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}`,
      buildJsonInit('DELETE', body),
      options,
    );
  }

  /** Get plugin configuration */
  getPluginConfig<T = unknown>(pluginId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/config`,
      { method: 'GET' },
      options,
    );
  }

  /** Save plugin configuration */
  updatePluginConfig<T = unknown>(
    pluginId: string,
    body: AstrBotDynamicConfig,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/config`,
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Set plugin log level */
  updatePluginLogLevel<T = unknown>(
    pluginId: string,
    body: {
      level?: 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL' | 'null';
      [key: string]: unknown;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/log-level`,
      { method: 'PUT', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get plugin configuration schema */
  getPluginConfigSchema<T = unknown>(
    pluginId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/config/schema`,
      { method: 'GET' },
      options,
    );
  }

  /** List uploaded files for a plugin file configuration item */
  listPluginConfigFiles<T = unknown>(
    pluginId: string,
    configKey: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/config-files/${encodePathSegment(configKey)}`,
      { method: 'GET' },
      options,
    );
  }

  /** Upload files for a plugin file configuration item */
  uploadPluginConfigFiles<T = unknown>(
    pluginId: string,
    configKey: string,
    body: AstrBotMultipartFields,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/config-files/${encodePathSegment(configKey)}`,
      { method: 'POST', body: toFormData(body) },
      options,
    );
  }

  /** Delete a plugin file configuration upload */
  deletePluginConfigFile<T = unknown>(
    pluginId: string,
    body: AstrBotPluginConfigFileDeleteRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/config-files`,
      { method: 'DELETE', body: JSON.stringify(body) },
      options,
    );
  }

  /** Get plugin README content */
  getPluginReadme(pluginId: string, options: AstrBotRequestOptions = {}): Promise<string> {
    return this.http.requestText(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/readme`,
      { method: 'GET' },
      options,
    );
  }

  /** Get plugin CHANGELOG content */
  getPluginChangelog(pluginId: string, options: AstrBotRequestOptions = {}): Promise<string> {
    return this.http.requestText(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/changelog`,
      { method: 'GET' },
      options,
    );
  }

  /** Reload a plugin */
  reloadPlugin<T = unknown>(pluginId: string, options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/reload`,
      { method: 'POST' },
      options,
    );
  }

  /** Bind an installed plugin to a marketplace source */
  bindPluginSource<T = unknown>(
    pluginId: string,
    body: AstrBotPluginSourceBindRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/source`,
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Enable or disable a plugin */
  setPluginEnabled<T = unknown>(
    pluginId: string,
    body: AstrBotEnabledPatch,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/enabled`,
      { method: 'PATCH', body: JSON.stringify(body) },
      options,
    );
  }

  /** Update or reinstall a plugin */
  updatePlugin<T = unknown>(
    pluginId: string,
    body?: AstrBotPluginUpdateRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/${encodePathSegment(pluginId)}/update`,
      buildJsonInit('POST', body),
      options,
    );
  }

  /** Update multiple plugins */
  updatePlugins<T = unknown>(
    body: AstrBotPluginBatchUpdateRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/plugins/update',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Check whether a plugin version constraint is supported */
  checkPluginVersionSupport<T = unknown>(
    body: AstrBotPluginVersionSupportRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/plugins/version-support/check',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Validate a plugin repository before installation */
  validatePluginRepo<T = unknown>(
    body: AstrBotPluginValidateRepoRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/plugins/validate/repo',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** List failed plugins and errors */
  listFailedPlugins<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/plugins/failed', { method: 'GET' }, options);
  }

  /** Uninstall a failed plugin */
  uninstallFailedPlugin<T = unknown>(
    pluginId: string,
    body?: {
      delete_config?: boolean;
      delete_data?: boolean;
      [key: string]: unknown;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/failed/${encodePathSegment(pluginId)}`,
      buildJsonInit('DELETE', body),
      options,
    );
  }

  /** Reload a failed plugin */
  reloadFailedPlugin<T = unknown>(
    pluginId: string,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      `/api/v1/plugins/failed/${encodePathSegment(pluginId)}/reload`,
      { method: 'POST' },
      options,
    );
  }

  /** Install a plugin from GitHub */
  installPluginFromGithub<T = unknown>(
    body: AstrBotPluginRepositoryInstallRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/plugins/install/github',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Install a plugin with a shallow Git clone */
  installPluginFromGit<T = unknown>(
    body: AstrBotPluginRepositoryInstallRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/plugins/install/git',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Install a plugin from a downloadable ZIP URL */
  installPluginFromUrl<T = unknown>(
    body: AstrBotPluginUrlInstallRequest,
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/plugins/install/url',
      { method: 'POST', body: JSON.stringify(body) },
      options,
    );
  }

  /** Install a plugin from an uploaded ZIP file */
  installPluginFromUpload<T = unknown>(
    body: {
      file: AstrBotMultipartFile;
    },
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      '/api/v1/plugins/install/upload',
      { method: 'POST', body: toFormData(body) },
      options,
    );
  }

  /** List plugin marketplace entries */
  listPluginMarket<T = unknown>(
    params: {
      page?: number;
      page_size?: number;
      category?: string;
      sort?: 'recommended' | 'downloads' | 'updated' | 'name';
      keyword?: string;
      force_refresh?: boolean;
      custom_registry?: string;
    } = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(
      withQuery('/api/v1/plugins/market', params),
      { method: 'GET' },
      options,
    );
  }

  /** List plugin marketplace categories */
  listPluginMarketCategories<T = unknown>(options: AstrBotRequestOptions = {}): Promise<T> {
    return this.http.request<T>('/api/v1/plugins/market/categories', { method: 'GET' }, options);
  }
}
