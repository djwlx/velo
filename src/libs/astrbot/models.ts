// 由 AstrBot OpenAPI v1 的 /components/schemas 生成，保持与接口契约一致。

export type AstrBotHTTPValidationError = {
  detail?: AstrBotValidationError[];
};

export type AstrBotValidationError = {
  loc: Array<string | number>;
  msg: string;
  type: string;
  input?: unknown;
  ctx?: Record<string, unknown>;
};

export type AstrBotViewActionRequest = {
  action_id: string;
  interaction_id: string;
  expected_revision: number;
  data?: unknown;
};

export type AstrBotBotCleanupTarget =
  | 'custom_rules'
  | 'preferences'
  | 'routing'
  | 'cron_jobs'
  | 'conversations'
  | 'message_history'
  | 'traces'
  | 'stats';

export type AstrBotSuccessEnvelope = {
  status: 'ok';
  message?: string;
  data: unknown;
};

export type AstrBotAgentConfigRequest = {
  name: string;
  description?: string;
  enabled?: boolean;
  runtime: string;
  config?: Record<string, unknown>;
};

export type AstrBotDynamicConfig = Record<string, unknown>;

export type AstrBotProviderCapability =
  | 'chat'
  | 'agent'
  | 'stt'
  | 'tts'
  | 'embedding'
  | 'rerank'
  | 'decision';

export type AstrBotCreateConfigProfileRequest = {
  name?: string;
  config?: AstrBotDynamicConfig;
};

export type AstrBotRenameRequest = {
  name: string;
};

export type AstrBotNameRequest = {
  name: string;
};

export type AstrBotConfigRoutesReplaceRequest = {
  routing: Record<string, string>;
};

export type AstrBotConfigRouteUpsertRequest = {
  config_id: string;
};

export type AstrBotBotConfigRequest = {
  id?: string;
  name?: string;
  type: string;
  enabled?: boolean;
  config: AstrBotDynamicConfig;
};

export type AstrBotBotRegistrationRequest = {
  action: 'start' | 'poll' | 'verify';
  platform_config?: AstrBotDynamicConfig;
  registration_code?: string;
  device_code?: string;
  verify_code?: string;
  qrcode?: string;
  [key: string]: unknown;
};

export type AstrBotEnabledPatch = {
  enabled: boolean;
};

export type AstrBotProviderSourceConfigRequest = {
  id?: string;
  config: AstrBotDynamicConfig;
};

export type AstrBotProviderConfigRequest = {
  id?: string;
  provider_source_id?: string;
  capability?: AstrBotProviderCapability;
  enabled?: boolean;
  config: AstrBotDynamicConfig;
};

export type AstrBotChatFlags = {
  enable_inline_genui?: boolean;
  enable_default_system_prompt?: boolean;
  enable_streaming?: boolean;
  enable_reasoning?: boolean;
};

export type AstrBotChatRequest = {
  locale?: string;
  username?: string;
  session_id?: string;
  conversation_id?: string;
  message: string | AstrBotMessagePart[];
  config_id?: string;
  config_name?: string;
  selected_provider?: string;
  selected_model?: string;
  enable_streaming?: boolean;
  flags?: AstrBotChatFlags;
  _skip_user_history?: boolean;
  _turn_id?: string;
  _platform_history_id?: string;
  _thread_selected_text?: string;
};

export type AstrBotChatSessionBatchDeleteRequest = {
  session_ids: string[];
};

export type AstrBotChatSessionPatchRequest = {
  display_name?: string;
};

export type AstrBotChatMessagePatchRequest = {
  content: Record<string, unknown>;
};

export type AstrBotChatMessageRegenerateRequest = {
  locale?: string;
  selected_provider?: string;
  selected_model?: string;
  enable_streaming?: boolean;
  flags?: AstrBotChatFlags;
};

export type AstrBotChatThreadCreateRequest = {
  session_id: string;
  parent_message_id: string | number;
  selected_text: string;
};

export type AstrBotChatThreadMessageRequest = {
  locale?: string;
  message: string | AstrBotMessagePart[];
  selected_provider?: string;
  selected_model?: string;
  enable_streaming?: boolean;
  flags?: AstrBotChatFlags;
};

export type AstrBotChatProjectRequest = {
  title?: string;
  emoji?: string;
  description?: string;
  workspace_type?: 'session' | 'project' | 'custom';
  workspace_path?: string;
};

export type AstrBotImMessageRequest = {
  umo: string;
  message: string | AstrBotMessagePart[];
};

export type AstrBotFileUploadRequest = {
  file: string;
};

export type AstrBotInstalledPlugin = {
  name: string | null;
  root_dir_name: string | null;
  activated: boolean;
  failed: boolean;
  error?: string;
  views?: Array<{
    name: string;
    title?: string;
    description?: string;
    icon_url?: string;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
};

export type AstrBotPluginUpdateRequest = {
  reinstall?: boolean;
};

export type AstrBotPluginSourceBindRequest = {
  install_method?: string;
  registry_url?: string | null;
  market_plugin_id?: string;
};

export type AstrBotPluginBatchUpdateRequest = {
  plugin_id?: string;
  plugin_ids?: string[];
  reinstall?: boolean;
  update_all?: boolean;
  [key: string]: unknown;
};

export type AstrBotPluginVersionSupportRequest = {
  astrbot_version?: string;
};

export type AstrBotPluginRepositoryInstallRequest = {
  repository: string;
  ref?: string;
  download_url?: string;
  proxy?: string;
  ignore_version_check?: boolean;
  install_method?: string;
  registry_url?: string | null;
  market_plugin_id?: string;
};

export type AstrBotPluginUrlInstallRequest = {
  url: string;
  download_url?: string;
  proxy?: string;
  ignore_version_check?: boolean;
  install_method?: string;
  registry_url?: string | null;
  market_plugin_id?: string;
};

export type AstrBotPluginValidateRepoRequest = {
  repository?: string;
  url?: string;
  proxy?: string;
};

export type AstrBotPluginUploadInstallRequest = {
  file: string;
};

export type AstrBotPluginConfigFileDeleteRequest = {
  path: string;
};

export type AstrBotPluginSourceRequest = {
  id?: string;
  name?: string;
  url: string;
};

export type AstrBotMcpServerConfig = {
  name: string;
  enabled?: boolean;
  transport?: 'stdio' | 'sse' | 'streamable_http';
  command?: string;
  args?: string[];
  url?: string;
  headers?: Record<string, string>;
  timeout?: number;
  [key: string]: unknown;
};

export type AstrBotModelScopeSyncRequest = {
  access_token?: string;
};

export type AstrBotSkillUploadRequest = {
  file: string;
  overwrite?: boolean;
};

export type AstrBotSkillPatchRequest = {
  enabled?: boolean;
  display_name?: string;
  description?: string;
  resource_key?: string;
};

export type AstrBotNeoCandidateActionRequest = {
  candidate_id: string;
  [key: string]: unknown;
};

export type AstrBotNeoReleaseActionRequest = {
  release_id: string;
  [key: string]: unknown;
};

export type AstrBotSourceSelectionGroup = {
  kind: 'tool' | 'skill';
  source: 'plugin' | 'mcp' | 'local' | 'astrbot';
  source_id?: string | null;
  items: string[] | null;
};

export type AstrBotPersonaRequest = {
  persona_id: string;
  system_prompt: string;
  begin_dialogs?: string[];
  folder_id?: string;
  tools?: Array<string | AstrBotSourceSelectionGroup> | null;
  skills?: Array<string | AstrBotSourceSelectionGroup> | null;
  custom_error_message?: string;
  [key: string]: unknown;
};

export type AstrBotPersonaFolderRequest = {
  name?: string;
  parent_id?: string;
  description?: string;
  [key: string]: unknown;
};

export type AstrBotPersonaMoveRequest = {
  persona_id: string;
  folder_id?: string;
  [key: string]: unknown;
};

export type AstrBotReorderRequest = {
  items: Array<{
    id: string;
    type: 'persona' | 'folder';
    sort_order: number;
  }>;
};

export type AstrBotSessionRuleRequest = {
  profile_id?: string | null;
  user_alias?: string;
  umo: string;
  rule_key: string;
  rule_value?: AstrBotDynamicConfig;
  [key: string]: unknown;
};

export type AstrBotUmoListRequest = {
  umo?: string;
  umos?: string[];
  scope?: 'all' | 'group' | 'private' | 'custom_group';
  group_id?: string;
  rule_key?: string;
};

export type AstrBotSessionGroupRequest = {
  name?: string;
  umos?: string[];
  add_umos?: string[];
  remove_umos?: string[];
};

export type AstrBotConversationPatchRequest = {
  title?: string;
  persona_id?: string;
};

export type AstrBotConversationMessagesReplaceRequest = {
  user_id?: string;
  messages?: Array<Record<string, unknown>>;
  history?: Array<Record<string, unknown>>;
};

export type AstrBotConversationRef = {
  user_id: string;
  cid: string;
};

export type AstrBotConversationBatchDeleteRequest = {
  conversations: AstrBotConversationRef[];
};

export type AstrBotConversationExportRequest = {
  conversations?: AstrBotConversationRef[];
  conversation_ids?: string[];
  format?: 'json' | 'markdown';
};

export type AstrBotChatUploadInitRequest = {
  filename: string;
  total_size: number;
  content_type?: string;
};

export type AstrBotChatUploadSessionRequest = {
  upload_id: string;
};

export type AstrBotChatChunkUploadRequest = {
  upload_id: string;
  chunk_index: number;
  chunk: string;
};

export type AstrBotT2iTemplateRequest = {
  name: string;
  content: string;
  [key: string]: unknown;
};

export type AstrBotT2iTemplateContentRequest = {
  content: string;
  [key: string]: unknown;
};

export type AstrBotMessagePartType =
  | 'text'
  | 'plain'
  | 'image'
  | 'file'
  | 'audio'
  | 'record'
  | 'video'
  | 'reply';

export type AstrBotMessagePart = {
  type: AstrBotMessagePartType;
  text?: string;
  attachment_id?: string;
  url?: string;
  filename?: string;
  stored_filename?: string;
  mime_type?: string;
  [key: string]: unknown;
};
