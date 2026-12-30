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
  | 'autoUpdateMessageNotify'
  | 'mailHost'
  | 'mailPort'
  | 'mailSecure'
  | 'mailUser'
  | 'mailPassword'
  | 'mailFrom'
  | 'mailFromName'
  | 'astrbotBaseUrl'
  | 'astrbotApiKey'
  | 'astrbotRecipient'
  | 'aiBaseUrl'
  | 'aiApiKey'
  | 'aiModel'
  | 'cloudflareImageBaseUrl'
  | 'cloudflareImageApiToken'
  | 'cloudflareImageUploadFolder'
  | 'cloudflareImageSmallChannelName'
  | 'cloudflareImageLargeChannelName'
  | 'cloudflareImageLargeChannelType'
  | 'cloudflareImageUploadThread'
  | 'picacgEmail'
  | 'picacgPassword'
  | 'picacgUsername'
  | 'picacgAvatar'
  | 'picacgLocalProxy'
  | 'ehentaiBaseUrl'
  | 'ehentaiUsername'
  | 'ehentaiCookie'
  | 'ehentaiLocalProxy'
  | 'jmcomicBaseUrl'
  | 'jmcomicUsername'
  | 'jmcomicPassword'
  | 'jmcomicCookie'
  | 'jmcomicUid'
  | 'jmcomicDisplayName'
  | 'jmcomicAvatar'
  | 'jmcomicLocalProxy'
  | 'mangaLibraryRoots';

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
