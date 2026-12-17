export enum ConfigKey {
  cookie115 = 'cookie115',
  proxy115 = 'proxy115',
  disabledPicProviders = 'disabledPicProviders',
}

export const sensitiveConfigKeys = new Set<ConfigKey>([ConfigKey.cookie115]);
