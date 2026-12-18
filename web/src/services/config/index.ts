import { request } from '@/utils/request';

export interface AppVersion {
  version: string;
}

export const getVersion = () => request<AppVersion>('/config/version');

export type ConfigValueKey =
  | 'cookie115'
  | 'proxy115'
  | 'disabledPicProviders'
  | 'autoUpdatePicEnabled'
  | 'autoUpdatePicProviders'
  | 'picAutoUpdateState'
  | 'autoUpdateMailNotify'
  | 'mailHost'
  | 'mailPort'
  | 'mailSecure'
  | 'mailUser'
  | 'mailPassword'
  | 'mailFrom'
  | 'mailFromName';

export type ConfigValues = Record<ConfigValueKey, string>;

/** 批量读取配置；`keys` 省略时返回全部配置项。 */
export const getConfigValues = (keys?: ConfigValueKey[]) =>
  request<{ values: Partial<ConfigValues> }>(
    keys && keys.length > 0
      ? `/config?keys=${encodeURIComponent(keys.join(','))}`
      : '/config'
  );

/** 批量写入配置。 */
export const saveConfigValues = (values: Partial<ConfigValues>) =>
  request<{ values: Partial<ConfigValues> }>('/config', {
    method: 'POST',
    body: JSON.stringify({ values }),
  });

export interface MailConnectionTestResult {
  connected: boolean;
  latencyMs: number;
  greeting?: string;
  error?: string;
}

export const testMailConnection = (payload: {
  host: string;
  port: string;
  secure: boolean;
}) =>
  request<MailConnectionTestResult>('/mail/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
