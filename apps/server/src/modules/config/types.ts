export enum ConfigKey {
  /** @deprecated Migrated to velo_provider. */
  cookie115 = 'cookie115',
}

export const sensitiveConfigKeys = new Set<ConfigKey>([ConfigKey.cookie115]);
