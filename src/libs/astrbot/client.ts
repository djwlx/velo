import { AgentConfigsAPI } from './agent-configs.js';
import { BotsAPI } from './bots.js';
import { ChatAPI } from './chat.js';
import { ConfigProfilesAPI } from './config-profiles.js';
import { ConfigRoutesAPI } from './config-routes.js';
import { ConversationsAPI } from './conversations.js';
import { FilesAPI } from './files.js';
import { HttpClient } from './http.js';
import { ImAPI } from './im.js';
import { McpAPI } from './mcp.js';
import { PersonasAPI } from './personas.js';
import { PluginSourcesAPI } from './plugin-sources.js';
import { PluginViewsAPI } from './plugin-views.js';
import { PluginsAPI } from './plugins.js';
import { ProviderSourcesAPI } from './provider-sources.js';
import { ProvidersAPI } from './providers.js';
import { SessionsAPI } from './sessions.js';
import { SkillsAPI } from './skills.js';
import { SystemAPI } from './system.js';
import { T2iAPI } from './t2i.js';
import type {
  AstrBotClientOptions,
  AstrBotConnectionResult,
  AstrBotRequestOptions,
} from './types.js';

/**
 * AstrBot OpenAPI v1 SDK 主客户端。
 *
 * 统一处理 `X-API-Key` 鉴权、响应信封解析和超时，按接口域拆分 API。
 */
export class AstrBotClient {
  readonly baseUrl: string;
  readonly system: SystemAPI;
  readonly configProfiles: ConfigProfilesAPI;
  readonly configRoutes: ConfigRoutesAPI;
  readonly bots: BotsAPI;
  readonly providers: ProvidersAPI;
  readonly providerSources: ProviderSourcesAPI;
  readonly chat: ChatAPI;
  readonly im: ImAPI;
  readonly files: FilesAPI;
  readonly plugins: PluginsAPI;
  readonly pluginSources: PluginSourcesAPI;
  readonly pluginViews: PluginViewsAPI;
  readonly mcp: McpAPI;
  readonly skills: SkillsAPI;
  readonly personas: PersonasAPI;
  readonly sessions: SessionsAPI;
  readonly conversations: ConversationsAPI;
  readonly t2i: T2iAPI;
  readonly agentConfigs: AgentConfigsAPI;
  private readonly http: HttpClient;

  constructor(options: AstrBotClientOptions) {
    this.http = new HttpClient(options);
    this.baseUrl = this.http.baseUrl;
    this.system = new SystemAPI(this.http);
    this.configProfiles = new ConfigProfilesAPI(this.http);
    this.configRoutes = new ConfigRoutesAPI(this.http);
    this.bots = new BotsAPI(this.http);
    this.providers = new ProvidersAPI(this.http);
    this.providerSources = new ProviderSourcesAPI(this.http);
    this.chat = new ChatAPI(this.http);
    this.im = new ImAPI(this.http);
    this.files = new FilesAPI(this.http);
    this.plugins = new PluginsAPI(this.http);
    this.pluginSources = new PluginSourcesAPI(this.http);
    this.pluginViews = new PluginViewsAPI(this.http);
    this.mcp = new McpAPI(this.http);
    this.skills = new SkillsAPI(this.http);
    this.personas = new PersonasAPI(this.http);
    this.sessions = new SessionsAPI(this.http);
    this.conversations = new ConversationsAPI(this.http);
    this.t2i = new T2iAPI(this.http);
    this.agentConfigs = new AgentConfigsAPI(this.http);
  }

  /** 直接调用暂未封装的 AstrBot OpenAPI v1 路径。 */
  request<T>(
    path: string,
    init: RequestInit = {},
    options: AstrBotRequestOptions = {},
  ): Promise<T> {
    return this.http.request<T>(path, init, options);
  }

  /** 调用返回原始 `Response`（如 SSE 流）的 AstrBot 路径。 */
  requestRaw(
    path: string,
    init: RequestInit = {},
    options: AstrBotRequestOptions = {},
  ): Promise<Response> {
    return this.http.requestRaw(path, init, options);
  }

  async testConnection(signal?: AbortSignal): Promise<AstrBotConnectionResult> {
    const startedAt = Date.now();
    try {
      await this.system.getConfigSchema({ ...(signal ? { signal } : {}) });
      return { connected: true, latencyMs: Date.now() - startedAt };
    } catch (error) {
      return {
        connected: false,
        latencyMs: Date.now() - startedAt,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
