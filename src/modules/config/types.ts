export enum ConfigKey {
  cookie115 = 'cookie115',
  proxy115 = 'proxy115',
  disabledPicProviders = 'disabledPicProviders',
  picCacheRanges = 'picCacheRanges',
  autoUpdatePicEnabled = 'autoUpdatePicEnabled',
  autoUpdatePicProviders = 'autoUpdatePicProviders',
  picAutoUpdateState = 'picAutoUpdateState',
  autoUpdateMailNotify = 'autoUpdateMailNotify',
  mailHost = 'mailHost',
  mailPort = 'mailPort',
  mailSecure = 'mailSecure',
  mailUser = 'mailUser',
  mailPassword = 'mailPassword',
  mailFrom = 'mailFrom',
  mailFromName = 'mailFromName',
  astrbotBaseUrl = 'astrbotBaseUrl',
  astrbotApiKey = 'astrbotApiKey',
}

export const sensitiveConfigKeys = new Set<ConfigKey>([
  ConfigKey.cookie115,
  ConfigKey.mailPassword,
  ConfigKey.astrbotApiKey,
]);
